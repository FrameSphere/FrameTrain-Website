import { NextRequest, NextResponse } from 'next/server'
import { timingSafeEqual } from 'crypto'
import { prisma } from '@/lib/prisma'
import { isLikelyBot } from '@/lib/bot-detect'

// ─── Cookie-Banner-Statistik ──────────────────────────────────────────────────
//
// POST: Der Banner meldet anonym "shown", "granted" oder "denied". Gespeichert
//       wird nur ein Zähler pro Tag – keine IP, keine ID, kein Cookie. Deshalb
//       braucht diese Zählung selbst keine Einwilligung.
// GET:  JSON für das Manager-Dashboard (Header X-Admin-Token =
//       LIBRARY_ADMIN_SECRET, wie die Library-Admin-API). ?days=N, Standard 60.
//       "ignored" = angezeigt, aber weder akzeptiert noch abgelehnt.
// Bots:  Anfragen, deren Header nach Bot aussehen (lib/bot-detect), landen
//        nicht in shown/granted/denied. Ihre Anzeigen zählen separat als
//        "bots", ihre Klicks werden verworfen.

export const dynamic = 'force-dynamic'

const EVENTS = ['shown', 'granted', 'denied'] as const
type ConsentStatEvent = (typeof EVENTS)[number]

function today(): Date {
  const d = new Date()
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()))
}

export async function POST(req: NextRequest) {
  let event: unknown
  try {
    event = (await req.json())?.event
  } catch {
    return new NextResponse(null, { status: 400 })
  }
  if (!EVENTS.includes(event as ConsentStatEvent)) {
    return new NextResponse(null, { status: 400 })
  }
  const bot = isLikelyBot(req.headers.get('user-agent'), req.headers.get('accept-language'))
  if (bot && event !== 'shown') return new NextResponse(null, { status: 204 })
  const field = bot ? 'botShown' : (event as ConsentStatEvent)

  try {
    await prisma.consentStat.upsert({
      where: { day: today() },
      create: { day: today(), [field]: 1 },
      update: { [field]: { increment: 1 } },
    })
  } catch (err) {
    // Statistik darf nie stören – z.B. wenn die Tabelle noch fehlt.
    console.error('[consent-stats] count failed', err)
  }
  return new NextResponse(null, { status: 204 })
}

function authorized(req: NextRequest): boolean {
  const key = process.env.LIBRARY_ADMIN_SECRET
  if (!key) return false
  const a = Buffer.from(req.headers.get('x-admin-token') || '')
  const b = Buffer.from(key)
  return a.length === b.length && timingSafeEqual(a, b)
}

export async function GET(req: NextRequest) {
  if (!authorized(req)) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  const days = Math.min(Math.max(Number(req.nextUrl.searchParams.get('days')) || 60, 1), 366)
  const rows = await prisma.consentStat.findMany({ orderBy: { day: 'desc' }, take: days })

  const withIgnored = <T extends { shown: number; granted: number; denied: number }>(r: T) => ({
    ...r,
    ignored: Math.max(0, r.shown - r.granted - r.denied),
  })
  const total = rows.reduce(
    (s, r) => ({
      shown: s.shown + r.shown,
      granted: s.granted + r.granted,
      denied: s.denied + r.denied,
      bots: s.bots + r.botShown,
    }),
    { shown: 0, granted: 0, denied: 0, bots: 0 }
  )

  return NextResponse.json(
    {
      total: withIgnored(total),
      days: rows.map((r) =>
        withIgnored({
          day: r.day.toISOString().slice(0, 10),
          shown: r.shown,
          granted: r.granted,
          denied: r.denied,
          bots: r.botShown,
        })
      ),
    },
    { headers: { 'Cache-Control': 'no-store' } }
  )
}
