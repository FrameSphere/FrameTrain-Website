import { describe, expect, it } from 'vitest'
import { isLikelyBot } from '../bot-detect'

const LANG = 'de-DE,de;q=0.9,en;q=0.8'

describe('isLikelyBot', () => {
  it('lässt normale Browser durch', () => {
    const uas = [
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0',
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
    ]
    for (const ua of uas) expect(isLikelyBot(ua, LANG)).toBe(false)
  })

  it('erkennt Bots, Headless-Browser und Skripte', () => {
    const uas = [
      'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
      'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/131.0.0.0 Safari/537.36',
      'Mozilla/5.0 (Linux; Android 11; moto g power (2022)) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 Chrome-Lighthouse',
      'curl/8.7.1',
      'python-requests/2.32.3',
      'Mozilla/5.0 (compatible; AhrefsBot/7.0; +http://ahrefs.com/robot/)',
    ]
    for (const ua of uas) expect(isLikelyBot(ua, LANG)).toBe(true)
  })

  it('wertet fehlenden User-Agent oder fehlende Sprache als Bot', () => {
    const chrome = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
    expect(isLikelyBot(null, LANG)).toBe(true)
    expect(isLikelyBot('', LANG)).toBe(true)
    expect(isLikelyBot(chrome, null)).toBe(true)
    expect(isLikelyBot(chrome, '')).toBe(true)
  })
})
