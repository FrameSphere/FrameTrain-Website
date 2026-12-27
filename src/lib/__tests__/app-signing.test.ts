import { describe, expect, it } from 'vitest'
import { macOpensAnyway } from '../app-signing'

describe('macOpensAnyway', () => {
  it('gilt erst nach 1.15.0, dort fehlt „Dennoch öffnen“', () => {
    for (const v of [null, '', '1.14.9', '1.15.0']) expect(macOpensAnyway(v)).toBe(false)
    for (const v of ['1.15.1', 'v1.16.0', '2.0.0']) expect(macOpensAnyway(v)).toBe(true)
  })
})
