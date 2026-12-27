import { describe, expect, it } from 'vitest'
import { isLoginCode } from '@/components/PromoCapture'
import { generateUserCode } from '@/lib/desktop-login'

describe('Gutschein oder Anmeldecode?', () => {
  it('erkennt jeden Anmeldecode der App', () => {
    for (let i = 0; i < 500; i++) expect(isLoginCode(generateUserCode())).toBe(true)
  })
  it('lässt Gutscheine in Ruhe', () => {
    for (const c of ['REDDIT-FT-01', 'LAUNCH50', 'YOUTUBE-1', '']) expect(isLoginCode(c)).toBe(false)
  })
})
