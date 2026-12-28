import { describe, expect, it } from 'vitest'
import {
  clearOauthReturn, isAppReturn, OAUTH_RETURN_TTL_MS, oauthReturnPath, pendingVerificationHref, readOauthReturn, rememberOauthReturn,
} from '../post-login'

const AUTH = '/oauth/authorize?client_id=https%3A%2F%2Fclaude.ai%2Foauth%2Fmeta&state=a%2Bb&code_challenge=x'
function store() {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }
}

describe('return to the assistant approval', () => {
  it('accepts only the approval page on this site', () => {
    expect(oauthReturnPath(AUTH)).toBe(AUTH)
    expect(oauthReturnPath(`/de${AUTH}`)).toBe(`/de${AUTH}`)
    for (const bad of ['/payment?plan=yearly', '/dashboard', '//evil.example/oauth/authorize', 'https://evil.example/oauth/authorize',
      '/\\evil.example/oauth/authorize', '/oauth/authorize/../../dashboard', '/oauth/authorizeX', '/x?y=/oauth/authorize', null, 5]) {
      expect(oauthReturnPath(bad)).toBeNull()
    }
  })

  it('keeps the full query through the waiting page', () => {
    const href = pendingVerificationHref(AUTH)
    expect(new URL(href, 'https://x.invalid').searchParams.get('next')).toBe(AUTH)
    expect(oauthReturnPath('/connect?code=BCDF-GHJK')).toBe('/connect?code=BCDF-GHJK')
    expect(oauthReturnPath('/connect/x')).toBeNull()
    expect([isAppReturn('/en/connect?code=A'), isAppReturn(AUTH), isAppReturn('/connected')]).toEqual([true, false, false])
    expect(pendingVerificationHref('/payment')).toBe('/verify-email/pending')
    expect(pendingVerificationHref()).toBe('/verify-email/pending')
  })

  it('remembers, expires and clears', () => {
    const s = store()
    rememberOauthReturn('/payment', 1000, s)
    expect(readOauthReturn(1000, s)).toBeNull()
    rememberOauthReturn(AUTH, 1000, s)
    expect(readOauthReturn(2000, s)).toBe(AUTH)
    expect(readOauthReturn(1000 + OAUTH_RETURN_TTL_MS + 1, s)).toBeNull()
    clearOauthReturn(s)
    expect(readOauthReturn(2000, s)).toBeNull()
    s.setItem('ft_oauth_return', '{kaputt')
    expect(readOauthReturn(2000, s)).toBeNull()
    expect(readOauthReturn(2000, null)).toBeNull()
  })
})
