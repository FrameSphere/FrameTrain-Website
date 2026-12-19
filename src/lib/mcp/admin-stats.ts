import type { CallToolResult, ManifestTool } from './types'

// ─── Admin-Kennzahlen über den FrameTrain-Connector ───────────────────────────
//
// Ein Werkzeug nur für Betreiber: Es liefert Summen (Registrierungen, Abos,
// Umsatz, Cookie-Banner, optional Vercel-Besucher) und keine Daten einzelner
// Nutzer. Es erscheint nur für Konten, deren E-Mail in MCP_ADMIN_EMAILS steht
// (kommagetrennt). Ohne diese Variable sieht es niemand.
// Besucherzahlen kommen nur mit VERCEL_ANALYTICS_TOKEN (Vercel-Zugriffstoken,
// als „Sensitive“ gespeichert); VERCEL_PROJECT_ID und VERCEL_TEAM_ID sind optional.

export const ADMIN_STATS_TOOL = 'frametrain_admin_stats'

export const ADMIN_STATS_MANIFEST: ManifestTool = {
  name: ADMIN_STATS_TOOL,
  title: 'FrameTrain admin stats',
  description:
    'Operator-only key figures of frame-train.com: sign-ups, paying users, revenue, promo redemptions, cookie banner (shown, accepted, declined, ignored) and, if configured, website visitors. Totals only, no data of single users. Days are UTC.',
  inputSchema: {
    type: 'object',
    properties: {
      days: { type: 'integer', minimum: 7, maximum: 60, description: 'Length of the daily series, default 14.' },
    },
    additionalProperties: false,
  },
  annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
}

export function isAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false
  const list = (process.env.MCP_ADMIN_EMAILS || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)
  return list.includes(email.trim().toLowerCase())
}

const DAY = 86_400_000

function utcDay(ms: number): Date {
  const d = new Date(ms)
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()))
}

const key = (d: Date) => d.toISOString().slice(0, 10)

// Minimaler Prisma-Ausschnitt, damit die Funktion testbar bleibt.
export interface StatsDb {
  user: {
    count(args?: unknown): Promise<number>
    findMany(args: unknown): Promise<{ createdAt: Date }[]>
  }
  payment: {
    findMany(args: unknown): Promise<{ amount: number; currency: string; createdAt: Date; completedAt: Date | null }[]>
  }
  promoCodeRedemption: { count(args?: unknown): Promise<number> }
  consentStat: {
    findMany(args: unknown): Promise<{ day: Date; shown: number; granted: number; denied: number; botShown: number }[]>
  }
  libraryScript: { count(args?: unknown): Promise<number> }
}

async function vercelVisitors(since: Date, until: Date): Promise<{ day: string; visitors: number; pageviews: number }[] | null> {
  const token = process.env.VERCEL_ANALYTICS_TOKEN
  if (!token) return null
  const projectId = process.env.VERCEL_PROJECT_ID
  if (!projectId) return null
  const qs = new URLSearchParams({ projectId, since: since.toISOString(), until: until.toISOString(), limit: '61' })
  qs.append('by', 'day')
  if (process.env.VERCEL_TEAM_ID) qs.set('teamId', process.env.VERCEL_TEAM_ID)
  try {
    const r = await fetch(`https://api.vercel.com/v1/query/web-analytics/visits/aggregate?${qs}`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    })
    if (!r.ok) return null
    const body = (await r.json()) as { data?: { timestamp?: string; visitors?: number; pageviews?: number }[] }
    return (body.data || [])
      .filter((x) => typeof x.timestamp === 'string')
      .map((x) => ({ day: String(x.timestamp).slice(0, 10), visitors: Number(x.visitors) || 0, pageviews: Number(x.pageviews) || 0 }))
  } catch {
    return null
  }
}

export async function computeAdminStats(db: StatsDb, nowMs: number, days = 14) {
  const n = Math.min(Math.max(Math.round(days) || 14, 7), 60)
  const today = utcDay(nowMs)
  const from = new Date(today.getTime() - (n - 1) * DAY)
  const week = new Date(today.getTime() - 6 * DAY)
  const prevWeek = new Date(today.getTime() - 13 * DAY)
  const month = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1))
  const series0 = Math.min(from.getTime(), prevWeek.getTime())
  const now = new Date(nowMs)

  const [usersTotal, paying, lifetime, promoActive, trialing, newUsers, payments, redemptions7, consent, scriptsPending, visits] =
    await Promise.all([
      db.user.count(),
      db.user.count({ where: { hasPaid: true } }),
      db.user.count({ where: { lifetimeAccess: true } }),
      db.user.count({ where: { promoAccessUntil: { gt: now } } }),
      db.user.count({ where: { subscriptionTrialEnd: { gt: now } } }),
      db.user.findMany({ where: { createdAt: { gte: new Date(series0) } }, select: { createdAt: true } }),
      db.payment.findMany({
        where: { status: { in: ['completed', 'renewed'] }, createdAt: { gte: new Date(Math.min(series0, month.getTime(), today.getTime() - 29 * DAY)) } },
        select: { amount: true, currency: true, createdAt: true, completedAt: true },
      }),
      db.promoCodeRedemption.count({ where: { status: 'completed', createdAt: { gte: week } } }),
      db.consentStat.findMany({ where: { day: { gte: new Date(series0) } }, orderBy: { day: 'asc' } }),
      db.libraryScript.count({ where: { verified: false, rejectedAt: null } }),
      vercelVisitors(new Date(series0), new Date(nowMs)),
    ])

  const dayKeys: string[] = []
  for (let t = from.getTime(); t <= today.getTime(); t += DAY) dayKeys.push(key(new Date(t)))

  const signupsBy = new Map<string, number>()
  for (const u of newUsers) {
    const k = key(utcDay(u.createdAt.getTime()))
    signupsBy.set(k, (signupsBy.get(k) || 0) + 1)
  }
  const sumRange = (m: Map<string, number>, a: Date, b: Date) => {
    let s = 0
    for (let t = a.getTime(); t <= b.getTime(); t += DAY) s += m.get(key(new Date(t))) || 0
    return s
  }
  const yesterday = new Date(today.getTime() - DAY)

  const revBy = new Map<string, number>()
  let currency = 'eur'
  let revMonth = 0
  let rev30 = 0
  for (const p of payments) {
    const at = (p.completedAt || p.createdAt).getTime()
    currency = p.currency || currency
    const k = key(utcDay(at))
    revBy.set(k, (revBy.get(k) || 0) + p.amount)
    if (at >= month.getTime()) revMonth += p.amount
    if (at >= today.getTime() - 29 * DAY) rev30 += p.amount
  }

  const consentBy = new Map(consent.map((c) => [key(utcDay(c.day.getTime())), c]))
  const consentDay = (k: string) => {
    const c = consentBy.get(k)
    const shown = c?.shown || 0, granted = c?.granted || 0, denied = c?.denied || 0
    return { day: k, shown, granted, denied, ignored: Math.max(0, shown - granted - denied), bots: c?.botShown || 0 }
  }
  const cw = { shown: 0, granted: 0, denied: 0, ignored: 0 }
  for (let t = week.getTime(); t <= today.getTime(); t += DAY) {
    const c = consentDay(key(new Date(t)))
    cw.shown += c.shown; cw.granted += c.granted; cw.denied += c.denied; cw.ignored += c.ignored
  }

  const visitsBy = visits ? new Map(visits.map((v) => [v.day, v])) : null
  const visitSum = (a: Date, b: Date, f: 'visitors' | 'pageviews') => {
    if (!visitsBy) return null
    let s = 0
    for (let t = a.getTime(); t <= b.getTime(); t += DAY) s += visitsBy.get(key(new Date(t)))?.[f] || 0
    return s
  }

  return {
    generatedAt: new Date(nowMs).toISOString(),
    timeZone: 'UTC',
    users: {
      total: usersTotal,
      today: signupsBy.get(key(today)) || 0,
      yesterday: signupsBy.get(key(yesterday)) || 0,
      last7: sumRange(signupsBy, week, today),
      prev7: sumRange(signupsBy, prevWeek, new Date(week.getTime() - DAY)),
    },
    access: { paying, lifetime, promoActive, trialing },
    revenue: { currency, monthCents: revMonth, last30Cents: rev30, todayCents: revBy.get(key(today)) || 0, last7Cents: sumRange(revBy, week, today) },
    promo: { redemptionsLast7: redemptions7 },
    consent: { today: consentDay(key(today)), last7: cw },
    library: { pendingReview: scriptsPending },
    visitors: visitsBy
      ? { today: visitsBy.get(key(today))?.visitors || 0, last7: visitSum(week, today, 'visitors'), prev7: visitSum(prevWeek, new Date(week.getTime() - DAY), 'visitors'), pageviewsToday: visitsBy.get(key(today))?.pageviews || 0 }
      : null,
    daily: dayKeys.map((k) => {
      const c = consentDay(k)
      return {
        day: k,
        signups: signupsBy.get(k) || 0,
        revenueCents: revBy.get(k) || 0,
        bannerShown: c.shown,
        bannerAccepted: c.granted,
        bannerDeclined: c.denied,
        bannerIgnored: c.ignored,
        visitors: visitsBy ? visitsBy.get(k)?.visitors || 0 : null,
      }
    }),
  }
}

export async function adminStatsResult(db: StatsDb, args: Record<string, unknown>): Promise<CallToolResult> {
  const stats = await computeAdminStats(db, Date.now(), typeof args.days === 'number' ? args.days : 14)
  return { content: [{ type: 'text', text: JSON.stringify(stats) }], structuredContent: stats as unknown as Record<string, unknown> }
}
