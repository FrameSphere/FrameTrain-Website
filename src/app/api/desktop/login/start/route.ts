import { NextRequest, NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { getClientIp, rateLimit } from '@/lib/rate-limit'
import { randomSecret, sha256Hex } from '@/lib/mcp/crypto'
import { siteUrl } from '@/lib/seo'
import { generateUserCode, LOGIN_TTL_SECONDS, parseDevice, POLL_SECONDS } from '@/lib/desktop-login'

export const dynamic = 'force-dynamic'

/** Basis der Bestätigungsseite: live immer frame-train.com, lokal der eigene Port. */
function baseUrl(req: NextRequest): string {
  const host = req.headers.get('host') || ''
  if (/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)) return `http://${host}`
  return siteUrl
}

// Schritt 1 des Browser-Logins: Die App holt sich einen geheimen Code zum
// Nachfragen und einen kurzen Code, den der Nutzer im Browser vergleicht.
export async function POST(req: NextRequest) {
  const limit = await rateLimit(`desktop-login:${getClientIp(req.headers)}`, 30, 10 * 60 * 1000)
  if (!limit.ok) {
    return NextResponse.json(
      { error: 'rate_limited' },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds) } }
    )
  }

  const body = await req.json().catch(() => null)
  const device = parseDevice(body)
  if (!device) return NextResponse.json({ error: 'invalid_request' }, { status: 400 })
  const locale = body.locale === 'de' ? 'de' : 'en'

  const now = Date.now()
  // Alte Anfragen aufräumen; hier reicht das, es braucht keinen eigenen Cron
  await prisma.desktopLoginRequest.deleteMany({ where: { expiresAt: { lt: new Date(now - 24 * 60 * 60 * 1000) } } })

  const deviceCode = randomSecret('ftdc_')
  for (let attempt = 0; attempt < 3; attempt++) {
    const userCode = generateUserCode()
    try {
      await prisma.desktopLoginRequest.create({
        data: { ...device, deviceCodeHash: sha256Hex(deviceCode), userCode, expiresAt: new Date(now + LOGIN_TTL_SECONDS * 1000) },
      })
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') continue // Code schon vergeben
      throw err
    }
    return NextResponse.json({
      deviceCode,
      userCode,
      verificationUrl: `${baseUrl(req)}/${locale}/connect?code=${userCode}`,
      expiresIn: LOGIN_TTL_SECONDS,
      interval: POLL_SECONDS,
    })
  }
  return NextResponse.json({ error: 'try_again' }, { status: 503 })
}
