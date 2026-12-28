import type { GitHubRelease, Platform } from './github-releases'

// ─── Startweg-Statistik für das Manager-Dashboard ─────────────────────────────
//
// Wie viele App-Downloads gibt es, und an welchem Schritt bleiben neue Konten
// hängen? Alles wird aus Daten abgeleitet, die das Konto ohnehin hat (Downloads,
// Geräte, Verbindungen) – hier wird nichts zusätzlich erfasst. E-Mail-Adressen
// verlassen die Funktion nur gekürzt.

const DAY = 86_400_000
const PLATFORMS: Platform[] = ['mac', 'windows', 'linux']

export type Stage = 'registered' | 'verified' | 'downloaded' | 'appLogin' | 'appOnline' | 'paid'

export interface StatsUser {
  id: string
  email: string
  provider: string | null
  createdAt: Date
  emailVerified: boolean
  emailVerifiedAt: Date | null
  lifetimeAccess: boolean
  stripeSubscriptionId: string | null
  payments: { id: string }[]
  appDownloads: { platform: string; version: string; createdAt: Date }[]
  apiKeys: { kind: string; os: string | null; appVersion: string | null; createdAt: Date; lastUsedAt: Date | null }[]
  mcpDevices: { appVersion: string; createdAt: Date; lastSeenAt: Date }[]
  mcpConnections: { createdAt: Date; lastUsedAt: Date | null }[]
}

export interface StatsDownload {
  userId: string
  platform: string
  createdAt: Date
}

/** "beispiel@gmail.com" → "be***@gmail.com" */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf('@')
  if (at < 1) return '***'
  return `${email.slice(0, Math.min(2, at - 1))}***${email.slice(at)}`
}

const pick = (dates: (Date | null | undefined)[], f: (...n: number[]) => number): Date | null => {
  const ms = dates.filter((d): d is Date => !!d).map((d) => d.getTime())
  return ms.length ? new Date(f(...ms)) : null
}
const first = (dates: (Date | null | undefined)[]) => pick(dates, Math.min)
const last = (dates: (Date | null | undefined)[]) => pick(dates, Math.max)
const iso = (d: Date | null) => d?.toISOString() ?? null

export function userProgress(u: StatsUser, internal: boolean) {
  const byNewest = [...u.appDownloads].sort((a, b) => +b.createdAt - +a.createdAt)
  const device = u.apiKeys
    .filter((k) => k.kind === 'device')
    .sort((a, b) => +(b.lastUsedAt ?? b.createdAt) - +(a.lastUsedAt ?? a.createdAt))[0]

  const verified = u.emailVerified ? u.emailVerifiedAt ?? u.createdAt : null
  const appOnline = first(u.mcpDevices.map((d) => d.createdAt))
  // Geräteschlüssel entsteht beim Browser-Login, der Konto-Schlüssel wird bei
  // älteren App-Versionen benutzt. Fernzugriff setzt eine Anmeldung voraus.
  const appLogin = first([...u.apiKeys.map((k) => (k.kind === 'device' ? k.createdAt : k.lastUsedAt)), appOnline])
  // Geladen wird meist vor der Registrierung, also ohne Konto. Wer in der App
  // angemeldet war, hat sie sicher geladen; sonst bleibt der Download unbekannt.
  const downloaded = first(u.appDownloads.map((d) => d.createdAt)) ?? appLogin
  const paid = u.lifetimeAccess || !!u.stripeSubscriptionId || u.payments.length > 0

  const stage: Stage = paid
    ? 'paid'
    : appOnline
      ? 'appOnline'
      : appLogin
        ? 'appLogin'
        : downloaded
          ? 'downloaded'
          : verified
            ? 'verified'
            : 'registered'

  return {
    id: u.id,
    email: maskEmail(u.email),
    createdAt: u.createdAt.toISOString(),
    via: u.provider || 'email',
    internal,
    steps: {
      verified: iso(verified),
      aiConnected: iso(first(u.mcpConnections.map((c) => c.createdAt))),
      downloaded: iso(downloaded),
      appLogin: iso(appLogin),
      appOnline: iso(appOnline),
      paid,
    },
    platform: device?.os ?? byNewest[0]?.platform ?? null,
    appVersion: device?.appVersion ?? u.mcpDevices[0]?.appVersion ?? null,
    stage,
    lastActivityAt: iso(
      last([
        u.createdAt,
        ...u.appDownloads.map((d) => d.createdAt),
        ...u.apiKeys.map((k) => k.lastUsedAt),
        ...u.mcpDevices.map((d) => d.lastSeenAt),
        ...u.mcpConnections.map((c) => c.lastUsedAt),
      ])
    ),
  }
}

/** Trichter: Wer weiter ist, hat die Schritte davor geschafft (auch ohne eigenen Eintrag). */
export function funnel(users: ReturnType<typeof userProgress>[]) {
  const real = users.filter((u) => !u.internal)
  const count = (f: (u: (typeof real)[number]) => unknown) => real.filter(f).length
  return {
    registered: real.length,
    verified: count((u) => u.steps.verified),
    aiConnected: count((u) => u.steps.aiConnected),
    downloaded: count((u) => u.steps.downloaded),
    appLogin: count((u) => u.steps.appLogin),
    appOnline: count((u) => u.steps.appOnline),
    paid: count((u) => u.steps.paid),
  }
}

const perPlatform = (n: (p: Platform) => number) =>
  Object.fromEntries(PLATFORMS.map((p) => [p, n(p)])) as Record<Platform, number>

export interface GuestDownloads {
  day: Date
  platform: string
  count: number
}

export function downloadStats(rows: StatsDownload[], guests: GuestDownloads[], nowMs: number) {
  const d = new Date(nowMs)
  const today = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())
  // Ohne Konto gibt es nur Tagessummen, mit Konto einzelne Einträge
  const all = [...rows.map((r) => ({ at: r.createdAt, platform: r.platform, n: 1 })), ...guests.map((g) => ({ at: g.day, platform: g.platform, n: g.count }))]
  const sum = (f: (d: (typeof all)[number]) => boolean) => all.reduce((s, d) => s + (f(d) ? d.n : 0), 0)
  return {
    trackedSince: iso(first(all.map((d) => d.at))),
    total: sum(() => true),
    today: sum((d) => +d.at >= today),
    last7: sum((d) => +d.at >= today - 6 * DAY),
    guests: guests.reduce((s, g) => s + g.count, 0),
    users: new Set(rows.map((r) => r.userId)).size,
    byPlatform: perPlatform((p) => sum((d) => d.platform === p)),
  }
}

type CountedRelease = Pick<GitHubRelease, 'tag_name' | 'published_at' | 'draft' | 'prerelease'> & {
  assets: { name: string; download_count: number }[]
}

const INSTALLER: Record<Platform, RegExp> = {
  mac: /\.dmg$/i,
  windows: /\.(exe|msi)$/i,
  linux: /\.(AppImage|deb|rpm)$/i,
}

/** GitHubs Rohzähler – enthält Bots, eigene Tests und Updates der App. */
export function githubStats(releases: CountedRelease[]) {
  const live = releases
    .filter((r) => !r.draft && !r.prerelease)
    .sort((a, b) => +new Date(b.published_at) - +new Date(a.published_at))
  const sum = (rs: CountedRelease[], re: RegExp) =>
    rs.reduce((s, r) => s + r.assets.reduce((t, a) => t + (re.test(a.name) ? a.download_count : 0), 0), 0)
  const installers = (rs: CountedRelease[]) => PLATFORMS.reduce((s, p) => s + sum(rs, INSTALLER[p]), 0)
  return {
    installers: installers(live),
    updates: sum(live, /\.app\.tar\.gz$/i),
    latest: live[0] ? { version: live[0].tag_name, installers: installers(live.slice(0, 1)) } : null,
    byPlatform: perPlatform((p) => sum(live, INSTALLER[p])),
  }
}
