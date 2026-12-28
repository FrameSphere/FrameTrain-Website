import { describe, expect, it } from 'vitest'
import { downloadStats, funnel, githubStats, maskEmail, userProgress, type StatsUser } from '../start-stats'

const t = (day: number, h = 12) => new Date(Date.UTC(2026, 11, day, h))
const user = (over: Partial<StatsUser> = {}): StatsUser => ({
  id: 'u', email: 'beispiel@example.com', provider: 'google', createdAt: t(27), emailVerified: true, emailVerifiedAt: t(27),
  lifetimeAccess: false, stripeSubscriptionId: null, payments: [], appDownloads: [],
  apiKeys: [{ kind: 'account', os: null, appVersion: null, createdAt: t(27), lastUsedAt: null }],
  mcpDevices: [], mcpConnections: [], ...over,
})
const device = { kind: 'device', os: 'mac', appVersion: '1.15.1', createdAt: t(28), lastUsedAt: t(28, 13) }

describe('start-stats', () => {
  it('kürzt E-Mail-Adressen, auch sehr kurze', () => {
    expect(maskEmail('beispiel@example.com')).toBe('be***@example.com')
    expect(maskEmail('a@example.com')).toBe('***@example.com')
    expect(maskEmail('kaputt')).toBe('***')
    expect(JSON.stringify(userProgress(user(), false))).not.toContain('beispiel')
  })

  it('ein ungenutzter Konto-Schlüssel ist keine App-Anmeldung', () => {
    const p = userProgress(user({ mcpConnections: [{ createdAt: t(27), lastUsedAt: t(28) }] }), false)
    expect(p.stage).toBe('verified')
    expect(p.steps.aiConnected).not.toBeNull()
    expect(p.steps.appLogin).toBeNull()
    expect(p.steps.downloaded).toBeNull()
    expect(p.lastActivityAt).toBe(t(28).toISOString())
  })

  it('erkennt Download, App-Anmeldung, Fernzugriff und Zahlung; Testphase zählt nicht als Zahlung', () => {
    const dl = [{ platform: 'windows', version: 'v1.15.1', createdAt: t(27, 14) }]
    expect(userProgress(user({ appDownloads: dl }), false)).toMatchObject({ stage: 'downloaded', platform: 'windows' })
    expect(userProgress(user({ apiKeys: [device] }), false)).toMatchObject({ stage: 'appLogin', platform: 'mac', appVersion: '1.15.1' })
    // Geladen ohne Konto: die App-Anmeldung belegt den Download
    expect(userProgress(user({ apiKeys: [device] }), false).steps.downloaded).toBe(t(28).toISOString())
    expect(userProgress(user({ mcpDevices: [{ appVersion: '1.15.1', createdAt: t(28), lastSeenAt: t(28) }] }), false).stage).toBe('appOnline')
    expect(userProgress(user({ stripeSubscriptionId: 'sub' }), false).stage).toBe('paid')
  })

  it('Trichter ohne interne Konten; App-Anmeldung schließt den Download ein', () => {
    const f = funnel([
      userProgress(user(), false),
      userProgress(user({ apiKeys: [device] }), false),
      userProgress(user({ stripeSubscriptionId: 'sub' }), true),
    ])
    expect(f).toEqual({ registered: 2, verified: 2, aiConnected: 0, downloaded: 1, appLogin: 1, appOnline: 0, paid: 0 })
  })

  it('zählt Downloads nach Zeitraum, Konto und System', () => {
    const rows = [
      { userId: 'a', platform: 'mac', createdAt: t(28, 1) },
      { userId: 'a', platform: 'mac', createdAt: t(22, 0) },
      { userId: 'b', platform: 'windows', createdAt: t(21, 23) },
    ]
    expect(downloadStats(rows, [{ day: t(28, 0), platform: 'linux', count: 4 }], +t(28))).toEqual({
      trackedSince: t(21, 23).toISOString(), total: 7, today: 5, last7: 6, guests: 4, users: 2, byPlatform: { mac: 2, windows: 1, linux: 4 },
    })
    expect(downloadStats([], [], +t(28)).trackedSince).toBeNull()
  })

  it('GitHub: Signaturen und Entwürfe zählen nicht, Updates getrennt', () => {
    const r = (tag_name: string, published_at: string, draft: boolean, assets: [string, number][]) => ({
      tag_name, published_at, draft, prerelease: false, assets: assets.map(([name, download_count]) => ({ name, download_count })),
    })
    expect(
      githubStats([
        r('v1', '2026-12-01T00:00:00Z', false, [['a.dmg', 2], ['a.deb', 1]]),
        r('v2', '2026-12-02T00:00:00Z', false, [['a.exe', 3], ['a.exe.sig', 9], ['a.app.tar.gz', 4]]),
        r('v3', '2026-12-03T00:00:00Z', true, [['a.dmg', 99]]),
      ])
    ).toEqual({ installers: 6, updates: 4, latest: { version: 'v2', installers: 3 }, byPlatform: { mac: 2, windows: 3, linux: 1 } })
  })
})
