import { describe, expect, it } from 'vitest'
import { onboardingMail } from '../onboarding-emails'

const ctx = { registeredAt: new Date('2026-12-20'), trialEndsAt: null, unsubscribeUrl: 'https://frame-train.com/x' }

describe('first onboarding mail', () => {
  it.each(['de', 'en'] as const)('mentions the chat prompt only when the app is connected (%s)', (locale) => {
    const on = onboardingMail(1, { ...ctx, locale, appConnected: true })
    const off = onboardingMail(1, { ...ctx, locale, appConnected: false })
    expect(on.html).toContain('/docs/mcp')
    expect(on.text).toContain('Claude')
    expect(on.html + on.text).not.toMatch(/undefined|\$\{|\\n/)
    expect(off.html + off.text).not.toContain('Claude')
  })
})
