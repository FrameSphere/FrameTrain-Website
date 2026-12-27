import { describe, expect, it } from 'vitest'
import { freeAccessUntil } from '../free-access'

const until = new Date('2027-01-10T12:00:00Z')
const base = { promoAccessUntil: until, stripeSubscriptionId: null, lifetimeAccess: false }

describe('freeAccessUntil', () => {
  it('nennt das Ende der Testphase', () => {
    expect(freeAccessUntil(base)).toBe('2027-01-10T12:00:00.000Z')
  })
  it('schweigt bei Abo, dauerhaftem Zugang und ohne Enddatum', () => {
    expect(freeAccessUntil({ ...base, stripeSubscriptionId: 'sub_1' })).toBeNull()
    expect(freeAccessUntil({ ...base, lifetimeAccess: true })).toBeNull()
    expect(freeAccessUntil({ ...base, promoAccessUntil: null })).toBeNull()
  })
})
