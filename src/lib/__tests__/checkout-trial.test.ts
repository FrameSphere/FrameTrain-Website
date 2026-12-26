import { describe, expect, it } from 'vitest'
import { stripeTrialEnd } from '../checkout-trial'

const now = Date.UTC(2026, 11, 26, 12)
const nowSec = now / 1000
const H = 3600

describe('stripeTrialEnd', () => {
  it('lässt ein weit entferntes Ende unverändert', () => {
    expect(stripeTrialEnd(nowSec + 10 * 24 * H, now)).toBe(nowSec + 10 * 24 * H)
  })
  it('hebt 1 bis 48 Stunden Restzeit über die Stripe-Grenze', () => {
    for (const h of [0.5, 1, 24, 47, 48]) {
      expect(stripeTrialEnd(nowSec + h * H, now)).toBeGreaterThan(nowSec + 48 * H)
    }
  })
  it('gibt ohne Restzeit nichts zurück', () => {
    expect(stripeTrialEnd(undefined, now)).toBeUndefined()
    expect(stripeTrialEnd(nowSec - 1, now)).toBeUndefined()
  })
})
