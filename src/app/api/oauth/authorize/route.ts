import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getCurrentUser } from '@/lib/auth'
import { AUTH_CODE_TTL_MS } from '@/lib/mcp/config'
import { randomSecret, sha256Hex } from '@/lib/mcp/crypto'
import { buildClientRedirect, verifyConsentTicket } from '@/lib/mcp/authorize'
import { resolveClient } from '@/lib/mcp/clients'
import { assistantName } from '@/lib/mcp/assistant'
import { hasUsedApp } from '@/lib/mcp/devices'
import { rateLimit } from '@/lib/rate-limit'
import { sendDownloadLinkEmail } from '@/lib/resend'

// Formular-Ziel der Zustimmungsseite /[locale]/oauth/authorize.
// Das Ticket bindet die bereits geprueften Parameter an den Nutzer; das
// auth-token-Cookie (SameSite=Lax) muss zum Ticket passen.
export const dynamic = 'force-dynamic'

/**
 * Link zum Startweg per Mail, damit niemand nach dem Verbinden ohne App
 * haengen bleibt. Ein Fehler oder ein langsamer Versand darf die Verbindung
 * nie aufhalten.
 */
async function mailStartLink(userId: string, email: string, locale: 'de' | 'en', assistant: string | null) {
  const send = async () => {
    const limit = await rateLimit(`download-link:user:${userId}`, 3, 60 * 60 * 1000)
    if (limit.ok) await sendDownloadLinkEmail(email, locale, assistant)
  }
  await Promise.race([
    send().catch((e) => console.error('Startlink-Mail nach KI-Verbindung fehlgeschlagen:', e)),
    new Promise((r) => setTimeout(r, 4000)),
  ])
}

export async function POST(req: NextRequest) {
  const form = await req.formData()
  const ticket = verifyConsentTicket(form.get('ticket'))
  const user = await getCurrentUser()
  if (!ticket || !user || user.userId !== ticket.userId) {
    return NextResponse.json({ error: 'Die Anfrage ist abgelaufen. Bitte starte die Verbindung erneut.' }, { status: 400 })
  }
  const p = ticket.params
  const client = await resolveClient(p.clientId)
  if (!client) return NextResponse.json({ error: 'Unbekannter Client' }, { status: 400 })

  const decision = form.get('decision')
  if (decision !== 'approve' && decision !== 'approve_mail') {
    return NextResponse.redirect(
      buildClientRedirect(p.redirectUri, { error: 'access_denied', error_description: 'The user denied the request', state: p.state }),
      303,
    )
  }

  const dbUser = await prisma.user.findUnique({ where: { id: user.userId }, select: { hasPaid: true, email: true, onboardingEmails: true } })
  if (!dbUser?.hasPaid) {
    return NextResponse.redirect(
      buildClientRedirect(p.redirectUri, { error: 'access_denied', error_description: 'No active FrameTrain subscription', state: p.state }),
      303,
    )
  }

  const connectionKey = { userId_clientId: { userId: user.userId, clientId: client.clientId } }
  const known = await prisma.mcpConnection.findUnique({ where: connectionKey, select: { id: true } })
  await prisma.mcpConnection.upsert({
    where: connectionKey,
    create: { userId: user.userId, clientId: client.clientId, clientName: client.clientName },
    update: { clientName: client.clientName, revokedAt: null },
  })

  const code = randomSecret('ftac_')
  await prisma.oAuthAuthCode.create({
    data: {
      codeHash: sha256Hex(code),
      clientId: client.clientId,
      userId: user.userId,
      redirectUri: p.redirectUri,
      codeChallenge: p.codeChallenge,
      scope: p.scope,
      resource: p.resource,
      expiresAt: new Date(Date.now() + AUTH_CODE_TTL_MS),
    },
  })

  // Von selbst nur bei der ersten Verbindung; am Handy hat der Nutzer die Mail ausdruecklich bestellt
  const wantsMail = decision === 'approve_mail' || (!known && dbUser.onboardingEmails)
  if (wantsMail && !(await hasUsedApp(user.userId))) {
    await mailStartLink(user.userId, dbUser.email, form.get('locale') === 'de' ? 'de' : 'en', assistantName(client.clientId, client.clientName))
  }

  return NextResponse.redirect(buildClientRedirect(p.redirectUri, { code, state: p.state }), 303)
}
