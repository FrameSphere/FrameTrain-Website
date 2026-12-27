import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import {
  MCP_PROTOCOL_VERSIONS,
  resourceUrl,
} from '@/lib/mcp/config'
import { bearerToken, corsJson, unauthorized, withCors } from '@/lib/mcp/http'
import { dispatchJsonRpc, RPC, type McpHandlers, SCOPED_SERVER_INSTRUCTIONS } from '@/lib/mcp/jsonrpc'
import { normalizeResource, verifyAccessToken } from '@/lib/mcp/tokens'
import { prismaTokenStore } from '@/lib/mcp/tokens-prisma'
import { deviceManifest, hasUsedApp, isOnline, latestDevice } from '@/lib/mcp/devices'
import { FALLBACK_TOOLS } from '@/lib/mcp/fallback'
import { storedTrainingProgress } from '@/lib/mcp/training-history'
import { setupResult, setupStep, setupText, STATUS_TOOL, STATUS_TOOL_MANIFEST } from '@/lib/mcp/setup-status'
import { hiddenToolsFor, isChatGptClient, isClaudeClient, isRemoteHidden, publicTool, textResult, type ManifestTool } from '@/lib/mcp/types'
import { timeoutResult, waitForJobResult } from '@/lib/mcp/jobs'
import { prismaJobStore } from '@/lib/mcp/jobs-prisma'
import { isAllowedOrigin } from '@/lib/mcp/origin'
import { callViewTool, isViewTool, listViewResources, readViewResource, VIEW_INSTRUCTIONS, viewToolsFor } from '@/lib/mcp/app-views'
import { ADMIN_STATS_MANIFEST, ADMIN_STATS_TOOL, adminStatsResult, isAdminEmail, type StatsDb } from '@/lib/mcp/admin-stats'

// Remote-MCP (Streamable HTTP, zustandslos, JSON-Antworten). Vertrag Abschnitt 6.
export const dynamic = 'force-dynamic'
// tools/call wartet bis 50 s auf die Desktop-App.
export const maxDuration = 60

function methodNotAllowed() {
  const res = withCors(
    NextResponse.json(
      { jsonrpc: '2.0', id: null, error: { code: RPC.INVALID_REQUEST, message: 'Method not allowed. Use POST.' } },
      { status: 405 },
    ),
  )
  res.headers.set('Allow', 'POST, OPTIONS')
  return res
}

export async function GET() {
  // Kein serverseitiger SSE-Stream (zustandslos).
  return methodNotAllowed()
}

export async function DELETE() {
  return methodNotAllowed()
}

export async function OPTIONS() {
  return withCors(new NextResponse(null, { status: 204 }))
}

export async function POST(req: NextRequest) {
  // 0. Origin (DNS-Rebinding / fremde Webseiten). Fehlender Origin = Server-zu-Server, erlaubt.
  if (!isAllowedOrigin(req.headers.get('origin'))) {
    return corsJson(
      { jsonrpc: '2.0', id: null, error: { code: -32000, message: 'Origin not allowed' } },
      { status: 403 },
    )
  }

  // 1. Auth: Bearer-Access-Token aus unserem OAuth-Server.
  const token = bearerToken(req)
  if (!token) return unauthorized()
  const grant = await verifyAccessToken(prismaTokenStore, token)
  if (!grant) return unauthorized('invalid_token', 'The access token is invalid or expired')
  if (normalizeResource(grant.resource) !== normalizeResource(resourceUrl())) {
    return unauthorized('invalid_token', 'The access token was issued for another resource')
  }

  const connection = await prisma.mcpConnection.findUnique({
    where: { id: grant.connectionId },
    select: { id: true, clientId: true, clientName: true, revokedAt: true, lastUsedAt: true, user: { select: { hasPaid: true, email: true, emailVerified: true } } },
  })
  if (!connection || connection.revokedAt) return unauthorized('invalid_token', 'The connection was disconnected')

  // 2. Protokollversion (Header ab 2025-06-18).
  const pv = req.headers.get('mcp-protocol-version')
  if (pv && !(MCP_PROTOCOL_VERSIONS as readonly string[]).includes(pv)) {
    return corsJson(
      { jsonrpc: '2.0', id: null, error: { code: RPC.INVALID_REQUEST, message: `Unsupported MCP-Protocol-Version: ${pv}` } },
      { status: 400 },
    )
  }

  // 3. Body
  let msg: unknown
  try {
    msg = await req.json()
  } catch {
    return corsJson({ jsonrpc: '2.0', id: null, error: { code: RPC.PARSE_ERROR, message: 'Parse error' } }, { status: 400 })
  }

  // lastUsedAt hoechstens einmal pro Minute schreiben.
  if (!connection.lastUsedAt || Date.now() - connection.lastUsedAt.getTime() > 60_000) {
    prisma.mcpConnection.update({ where: { id: connection.id }, data: { lastUsedAt: new Date() } }).catch(() => {})
  }

  const userId = grant.userId
  const hidden = hiddenToolsFor(connection)
  const isAdmin = isAdminEmail(connection.user.email)
  // Karten im Chat (MCP Apps) vorerst nur fuer Claude; ChatGPT behaelt seine eingereichte Liste.
  const withViews = isClaudeClient(connection)
  const handlers: McpHandlers = {
    instructions: isChatGptClient(connection) ? undefined : SCOPED_SERVER_INSTRUCTIONS + (withViews ? VIEW_INSTRUCTIONS : ''),
    resources: withViews ? { list: listViewResources, read: (uri) => readViewResource(uri, resourceUrl()) } : undefined,
    async listTools() {
      const device = await latestDevice(userId)
      const own = deviceManifest(device) ?? []
      const tools = (own.length > 0 ? own : FALLBACK_TOOLS).filter((t) => !isRemoteHidden(t.name, hidden) && t.name !== ADMIN_STATS_TOOL)
      const listed: ManifestTool[] = tools.map((t) => publicTool(t, hidden))
      // Ohne App braucht jeder Client die Statusabfrage, Claude immer.
      if ((withViews || own.length === 0) && !listed.some((t) => t.name === STATUS_TOOL)) listed.unshift(publicTool(STATUS_TOOL_MANIFEST, hidden))
      // publicTool entfernt _meta; die Karten brauchen den UI-Verweis.
      if (withViews) for (const v of viewToolsFor(tools.map((t) => t.name))) listed.push({ ...publicTool(v, hidden), _meta: v._meta })
      return isAdmin ? [...listed, publicTool(ADMIN_STATS_MANIFEST, hidden)] : listed
    },
    async callTool(name, args) {
      // Betreiber-Kennzahlen: nur für MCP_ADMIN_EMAILS, ohne Desktop-App.
      if (name === ADMIN_STATS_TOOL) {
        if (!isAdmin) return textResult(`Unknown tool: ${name}`, true)
        try {
          return await adminStatsResult(prisma as unknown as StatsDb, args || {})
        } catch {
          return textResult('Admin stats are not available right now.', true)
        }
      }
      if (isRemoteHidden(name, hidden)) {
        return textResult(`The tool "${name}" is not available through the FrameTrain connector. It only works in the desktop app or a local connection.`, true)
      }
      const device = await latestDevice(userId)
      const setup = {
        email: connection.user.email,
        hasPaid: connection.user.hasPaid,
        emailVerified: connection.user.emailVerified,
        appUsed: !!device || (await hasUsedApp(userId)),
        claude: withViews,
        device: device && {
          appVersion: device.appVersion,
          lastSeenAt: device.lastSeenAt,
          online: isOnline(device.lastSeenAt),
          toolCount: Array.isArray(device.manifest) ? device.manifest.length : 0,
        },
      }
      if (name === STATUS_TOOL) return setupResult(setup)
      if (!device || setupStep(setup) !== 'ready') return textResult(setupText(setup), true)
      const callApp = async (tool: string, toolArgs: Record<string, unknown>) => {
        const job = await prismaJobStore.create(
          { userId, deviceId: device.id, connectionId: connection.id, clientName: connection.clientName, tool, args: toolArgs },
          new Date(),
        )
        const outcome = await waitForJobResult(prismaJobStore, job.id, { signal: req.signal })
        return outcome.status === 'done' ? outcome.result : timeoutResult()
      }
      if (withViews && isViewTool(name)) {
        return callViewTool(name, args, callApp, (id) => storedTrainingProgress(userId, id))
      }
      return callApp(name, args)
    },
  }

  const response = await dispatchJsonRpc(msg, handlers)
  if (!response) return withCors(new NextResponse(null, { status: 202 }))
  return corsJson(response)
}
