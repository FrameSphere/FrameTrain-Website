import { NextRequest, NextResponse } from 'next/server'
import { timingSafeEqual } from 'crypto'
import { prisma } from '@/lib/prisma'
import { isAdminEmail } from '@/lib/mcp/admin-stats'
import { RELEASES_OWNER, RELEASES_REPO } from '@/lib/github-releases'
import { downloadStats, funnel, githubStats, userProgress } from '@/lib/start-stats'

// ─── App-Downloads und Startweg für das Manager-Dashboard ─────────────────────
//
// GET mit Header X-Admin-Token = LIBRARY_ADMIN_SECRET (wie /api/consent-stats).
// ?days=N, Standard 30: Zeitraum der Anmeldungen. Downloads zählen immer gesamt.

export const dynamic = 'force-dynamic'

function authorized(req: NextRequest): boolean {
  const key = process.env.LIBRARY_ADMIN_SECRET
  if (!key) return false
  const a = Buffer.from(req.headers.get('x-admin-token') || '')
  const b = Buffer.from(key)
  return a.length === b.length && timingSafeEqual(a, b)
}

async function github() {
  try {
    const headers: HeadersInit = { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }
    if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`
    const res = await fetch(`https://api.github.com/repos/${RELEASES_OWNER}/${RELEASES_REPO}/releases?per_page=100`, {
      headers,
      next: { revalidate: 600 },
      signal: AbortSignal.timeout(6000),
    })
    return res.ok ? githubStats(await res.json()) : null
  } catch {
    return null
  }
}

export async function GET(req: NextRequest) {
  if (!authorized(req)) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  const days = Math.min(Math.max(Math.round(Number(req.nextUrl.searchParams.get('days'))) || 30, 1), 366)
  const now = Date.now()

  const [downloads, guests, rows, gh] = await Promise.all([
    prisma.appDownload.findMany({ select: { userId: true, platform: true, createdAt: true } }),
    // Fehlt die Tabelle noch, zählen nur Downloads mit Konto
    prisma.guestDownloadStat.findMany({ select: { day: true, platform: true, count: true } }).catch(() => []),
    prisma.user.findMany({
      where: { createdAt: { gte: new Date(now - days * 86_400_000) } },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        email: true,
        provider: true,
        createdAt: true,
        emailVerified: true,
        emailVerifiedAt: true,
        lifetimeAccess: true,
        stripeSubscriptionId: true,
        payments: { where: { status: { in: ['completed', 'renewed'] } }, select: { id: true }, take: 1 },
        appDownloads: { select: { platform: true, version: true, createdAt: true } },
        apiKeys: { select: { kind: true, os: true, appVersion: true, createdAt: true, lastUsedAt: true } },
        mcpDevices: { select: { appVersion: true, createdAt: true, lastSeenAt: true }, orderBy: { lastSeenAt: 'desc' } },
        mcpConnections: { select: { createdAt: true, lastUsedAt: true } },
      },
    }),
    github(),
  ])

  const users = rows.map((u) => userProgress(u, isAdminEmail(u.email)))

  return NextResponse.json(
    {
      generatedAt: new Date(now).toISOString(),
      days,
      downloads: { ...downloadStats(downloads, guests, now), github: gh },
      funnel: funnel(users),
      users: users.slice(0, 100),
    },
    { headers: { 'Cache-Control': 'no-store' } }
  )
}
