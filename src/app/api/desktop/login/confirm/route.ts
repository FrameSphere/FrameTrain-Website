import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getCurrentUser } from '@/lib/auth'
import { rateLimit } from '@/lib/rate-limit'
import { accountHasAccess, normalizeUserCode } from '@/lib/desktop-login'

export const dynamic = 'force-dynamic'

// Browser-Seite /connect: Anfrage der App anzeigen (GET) und bestätigen oder
// ablehnen (POST). Beides nur mit Login-Cookie (SameSite=Lax).

async function load(rawCode: unknown) {
  const session = await getCurrentUser()
  if (!session) return { error: 'unauthorized', status: 401 } as const
  const limit = await rateLimit(`desktop-connect:${session.userId}`, 40, 10 * 60 * 1000)
  if (!limit.ok) return { error: 'rate_limited', status: 429 } as const

  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: { id: true, email: true, emailVerified: true, hasPaid: true, ownedTeam: { select: { accessUntil: true } } },
  })
  if (!user) return { error: 'unauthorized', status: 401 } as const

  const userCode = normalizeUserCode(rawCode)
  const request = userCode ? await prisma.desktopLoginRequest.findUnique({ where: { userCode } }) : null
  if (!request || request.status !== 'pending' || request.expiresAt < new Date()) {
    return { error: 'not_found', status: 404 } as const
  }
  if (!user.emailVerified) return { error: 'email_not_verified', status: 403 } as const
  if (!accountHasAccess(user)) return { error: 'no_access', status: 403 } as const
  return { user, request }
}

export async function GET(req: NextRequest) {
  const r = await load(req.nextUrl.searchParams.get('code'))
  if ('error' in r) return NextResponse.json({ error: r.error }, { status: r.status })
  const { userCode, deviceName, os } = r.request
  return NextResponse.json({ userCode, deviceName, os, email: r.user.email })
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) ?? {}
  const r = await load(body.code)
  if ('error' in r) return NextResponse.json({ error: r.error }, { status: r.status })
  const approve = body.approve === true
  const updated = await prisma.desktopLoginRequest.updateMany({
    where: { id: r.request.id, status: 'pending', expiresAt: { gt: new Date() } },
    data: { status: approve ? 'approved' : 'denied', userId: r.user.id },
  })
  if (updated.count !== 1) return NextResponse.json({ error: 'not_found' }, { status: 404 })
  return NextResponse.json({ ok: true })
}
