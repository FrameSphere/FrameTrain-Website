import { NextRequest, NextResponse } from 'next/server'
import { timingSafeEqual } from 'crypto'
import { prisma } from '@/lib/prisma'

// ─── Cookie-Banner-Statistik ──────────────────────────────────────────────────
//
// POST: Der Banner meldet anonym "shown", "granted" oder "denied". Gespeichert
//       wird nur ein Zähler pro Tag – keine IP, keine ID, kein Cookie. Deshalb
//       braucht diese Zählung selbst keine Einwilligung.
// GET:  Übersicht als Tabelle, geschützt per HTTP-Basic-Auth. Passwort ist
//       CONSENT_STATS_KEY (Benutzername egal). Ohne gesetzte Variable ist die
//       Übersicht gesperrt.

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
  const field = event as ConsentStatEvent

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
  const key = process.env.CONSENT_STATS_KEY
  if (!key) return false
  const header = req.headers.get('authorization') || ''
  if (!header.startsWith('Basic ')) return false
  let password = ''
  try {
    const decoded = Buffer.from(header.slice(6), 'base64').toString('utf8')
    password = decoded.slice(decoded.indexOf(':') + 1)
  } catch {
    return false
  }
  const a = Buffer.from(password)
  const b = Buffer.from(key)
  return a.length === b.length && timingSafeEqual(a, b)
}

function pct(part: number, whole: number): string {
  return whole > 0 ? `${Math.round((part / whole) * 100)} %` : '–'
}

export async function GET(req: NextRequest) {
  if (!authorized(req)) {
    return new NextResponse('Passwort erforderlich', {
      status: 401,
      headers: { 'WWW-Authenticate': 'Basic realm="FrameTrain Consent-Statistik"' },
    })
  }

  const rows = await prisma.consentStat.findMany({ orderBy: { day: 'desc' }, take: 60 })
  const sum = rows.reduce(
    (s, r) => ({ shown: s.shown + r.shown, granted: s.granted + r.granted, denied: s.denied + r.denied }),
    { shown: 0, granted: 0, denied: 0 }
  )

  const line = (label: string, r: { shown: number; granted: number; denied: number }, bold = false) => {
    const ignored = Math.max(0, r.shown - r.granted - r.denied)
    const cell = (v: string) => (bold ? `<td><b>${v}</b></td>` : `<td>${v}</td>`)
    return `<tr>${cell(label)}${cell(String(r.shown))}${cell(`${r.granted} (${pct(r.granted, r.shown)})`)}${cell(
      `${r.denied} (${pct(r.denied, r.shown)})`
    )}${cell(`${ignored} (${pct(ignored, r.shown)})`)}</tr>`
  }

  const html = `<!DOCTYPE html><html lang="de"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>Cookie-Banner-Statistik</title>
<style>
body{font-family:system-ui,sans-serif;margin:24px;color:#111}
table{border-collapse:collapse;font-variant-numeric:tabular-nums}
th,td{padding:6px 14px;border-bottom:1px solid #ddd;text-align:right}
th:first-child,td:first-child{text-align:left}
p{color:#555;max-width:640px}
</style></head><body>
<h1>Cookie-Banner</h1>
<p>„Angezeigt“ zählt Seitenaufrufe, bei denen der Banner erschienen ist (einmal pro geladenem Tab).
„Ignoriert“ = angezeigt, aber weder akzeptiert noch abgelehnt. Tage in UTC, die letzten 60.</p>
<table><thead><tr><th>Tag</th><th>Angezeigt</th><th>Akzeptiert</th><th>Abgelehnt</th><th>Ignoriert</th></tr></thead>
<tbody>${line('Summe', sum, true)}${rows
    .map((r) => line(r.day.toISOString().slice(0, 10), r))
    .join('')}</tbody></table></body></html>`

  return new NextResponse(html, {
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
  })
}
