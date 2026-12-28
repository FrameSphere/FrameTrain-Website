import { describe, expect, it } from 'vitest'
import { INSTALL_REQUEST, setupResult, setupStep, setupText, STATUS_TOOL_MANIFEST, type SetupInput } from '../setup-status'

const now = new Date('2026-12-21T12:00:00Z')
const device = { appVersion: '1.12.8', lastSeenAt: new Date('2026-12-21T09:00:00Z'), online: false, toolCount: 90 }
const base: SetupInput = { email: 'karol@example.com', hasPaid: true, emailVerified: true, device: null }

describe('setup status', () => {
  it('names exactly one missing step, in order', () => {
    expect(setupStep({ ...base, hasPaid: false, emailVerified: false })).toBe('confirm_email')
    expect(setupStep({ ...base, hasPaid: false, device: { ...device, online: true } })).toBe('activate_access')
    expect(setupStep(base)).toBe('install_app')
    expect(setupStep({ ...base, device })).toBe('open_app')
    expect(setupStep({ ...base, device: { ...device, online: true } })).toBe('ready')
    // Zugang vorhanden, E-Mail aber nie bestaetigt (Altkonto): nicht blockieren
    expect(setupStep({ ...base, emailVerified: false, device: { ...device, online: true } })).toBe('ready')
  })

  it('answers the status question without an error and masks the account', () => {
    const r = setupResult({ ...base, device }, now)
    expect(r.isError).toBeUndefined()
    expect(r.structuredContent).toEqual({ ready: false, next_step: 'open_app', app_online: false, app_version: '1.12.8' })
    expect(r.content[0].text).toContain('3 h ago')
    expect(r.content[0].text).toContain('ka***@example.com')
    expect(r.content[0].text).not.toContain('karol@example.com')
  })

  it('sends newcomers to one page and offers Claude Code only in Claude', () => {
    const chat = setupText(base, now)
    expect(chat).toContain('https://frame-train.com/start')
    expect(chat).not.toContain('Claude Code')
    const claude = setupText({ ...base, claude: true }, now)
    expect(claude).toContain('https://frame-train.com/start')
    expect(claude).toContain(INSTALL_REQUEST)
    expect(claude).toContain('only after they agree')
    // Das Konto gibt es schon: in der App nicht noch eins anlegen
    for (const text of [chat, claude]) expect(text).toContain('I already have an account')
  })

  it('does not ask to install an app that is already in use', () => {
    expect(setupStep({ ...base, appUsed: true })).toBe('enable_remote')
    expect(setupText({ ...base, appUsed: true }, now)).toContain('Settings > AI Connections')
  })

  it('works without an email and links to the right page', () => {
    expect(setupText({ ...base, email: null }, now)).toContain('https://frame-train.com/start')
    expect(setupText({ ...base, hasPaid: false }, now)).toContain('https://frame-train.com/payment')
    expect(setupText({ ...base, hasPaid: false, emailVerified: false }, now)).toContain('/verify-email/pending')
    expect(STATUS_TOOL_MANIFEST.annotations?.readOnlyHint).toBe(true)
  })
})
