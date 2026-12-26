import { describe, expect, it } from 'vitest'
import { accountHasAccess, generateUserCode, normalizeUserCode, parseDevice } from '@/lib/desktop-login'
import { hasBrowserLogin } from '@/lib/app-signing'

describe('Browser-Login', () => {
  it('erzeugte Codes sind gültig und überstehen Tippvarianten', () => {
    for (let i = 0; i < 50; i++) {
      const code = generateUserCode()
      expect(normalizeUserCode(code)).toBe(code)
      expect(normalizeUserCode(` ${code.toLowerCase().replace('-', ' ')} `)).toBe(code)
    }
  })
  it('lehnt falsche Codes ab', () => {
    for (const c of ['', 'BCDF', 'ABCD-EFGH', 'BCDF-GHJK-L', null, 5]) expect(normalizeUserCode(c)).toBeNull()
  })
  it('prüft Geräteangaben', () => {
    const ok = { deviceId: '1b2c3d4e-0000', deviceName: 'Mac\u0000Book', os: 'mac', appVersion: '1.13.0' }
    expect(parseDevice(ok)).toEqual({ ...ok, deviceName: 'MacBook' })
    expect(parseDevice({ ...ok, os: 'ios' })).toBeNull()
    expect(parseDevice({ ...ok, deviceId: 'kurz' })).toBeNull()
    expect(parseDevice({ ...ok, appVersion: undefined })).toBeNull()
    expect(parseDevice(null)).toBeNull()
  })
  it('Team-Inhaber: Rechnung zählt statt Abo', () => {
    expect(accountHasAccess({ hasPaid: true })).toBe(true)
    expect(accountHasAccess({ hasPaid: false, ownedTeam: { accessUntil: new Date(Date.now() + 1e6) } })).toBe(true)
    expect(accountHasAccess({ hasPaid: true, ownedTeam: { accessUntil: new Date(0) } })).toBe(false)
  })
  it('erkennt App-Versionen mit Browser-Login', () => {
    expect(['1.13.0', 'v1.13.0', 'v1.20.1', '2.0.0'].every(hasBrowserLogin)).toBe(true)
    expect([null, '', 'v1.12.9', '0.99.0'].some(hasBrowserLogin)).toBe(false)
  })
})
