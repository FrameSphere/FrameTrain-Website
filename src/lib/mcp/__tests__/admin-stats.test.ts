import { afterEach, describe, expect, it } from 'vitest'
import { computeAdminStats, isAdminEmail, type StatsDb } from '../admin-stats'

const NOW = Date.UTC(2026, 11, 19, 8, 0, 0)
const d = (y: number, m: number, day: number, h = 12) => new Date(Date.UTC(y, m, day, h))

function fakeDb(): StatsDb {
  return {
    user: {
      async count(args?: unknown) {
        const w = (args as { where?: Record<string, unknown> } | undefined)?.where
        if (!w) return 40
        if ('hasPaid' in w) return 7
        if ('lifetimeAccess' in w) return 2
        if ('promoAccessUntil' in w) return 3
        return 1
      },
      async findMany() {
        return [{ createdAt: d(2026, 11, 19, 6) }, { createdAt: d(2026, 11, 18) }, { createdAt: d(2026, 11, 10) }]
      },
    },
    payment: {
      async findMany() {
        return [
          { amount: 999, currency: 'eur', createdAt: d(2026, 11, 18), completedAt: d(2026, 11, 18) },
          { amount: 1999, currency: 'eur', createdAt: d(2026, 10, 30), completedAt: d(2026, 10, 30) },
        ]
      },
    },
    promoCodeRedemption: { async count() { return 4 } },
    consentStat: {
      async findMany() {
        return [{ day: new Date(Date.UTC(2026, 11, 19)), shown: 10, granted: 4, denied: 2, botShown: 5 }]
      },
    },
    libraryScript: { async count() { return 1 } },
  }
}

afterEach(() => { delete process.env.MCP_ADMIN_EMAILS })

describe('admin stats', () => {
  it('only lists configured admins', () => {
    expect(isAdminEmail('a@b.de')).toBe(false)
    process.env.MCP_ADMIN_EMAILS = 'Karol@Example.de, x@y.de'
    expect(isAdminEmail('karol@example.de')).toBe(true)
    expect(isAdminEmail('other@example.de')).toBe(false)
    expect(isAdminEmail(null)).toBe(false)
  })

  it('sums days in UTC and leaves visitors out without a token', async () => {
    const s = await computeAdminStats(fakeDb(), NOW, 14)
    expect(s.users).toMatchObject({ total: 40, today: 1, yesterday: 1, last7: 2, prev7: 1 })
    expect(s.access).toEqual({ paying: 7, lifetime: 2, promoActive: 3, trialing: 1 })
    expect(s.revenue.monthCents).toBe(999)
    expect(s.revenue.last30Cents).toBe(2998)
    expect(s.consent.today).toMatchObject({ shown: 10, granted: 4, denied: 2, ignored: 4 })
    expect(s.visitors).toBeNull()
    expect(s.daily).toHaveLength(14)
    expect(s.daily[13]).toMatchObject({ day: '2026-12-19', signups: 1, bannerIgnored: 4 })
  })
})
