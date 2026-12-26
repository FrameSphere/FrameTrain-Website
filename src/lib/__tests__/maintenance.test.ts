import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchMaintenance, NO_MAINTENANCE, parseMaintenance } from '../maintenance'

const since = '2026-12-26T20:00:00.000Z'

describe('parseMaintenance', () => {
  it('übernimmt eine aktive Wartung', () => {
    expect(parseMaintenance({ active: true, since })).toEqual({ active: true, since })
  })

  it('bleibt bei ungültigem Zeitpunkt aktiv, aber ohne since', () => {
    expect(parseMaintenance({ active: true, since: 'gestern' })).toEqual({ active: true, since: null })
  })

  it.each([null, undefined, 'x', {}, { active: false, since }, { active: 'true' }, { active: 1 }])(
    'zeigt bei %j keinen Banner',
    (data) => expect(parseMaintenance(data)).toEqual(NO_MAINTENANCE)
  )
})

describe('fetchMaintenance', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('liefert den Stand aus dem Manager', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ active: true, since })))
    expect(await fetchMaintenance()).toEqual({ active: true, since })
  })

  it('gilt als Normalbetrieb, wenn der Manager die Route nicht kennt', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ error: 'Not found' }, { status: 404 })))
    expect(await fetchMaintenance()).toEqual(NO_MAINTENANCE)
  })

  it('meldet unbekannt, wenn der Manager nicht erreichbar ist', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline') }))
    expect(await fetchMaintenance()).toBeNull()
  })

  it('meldet unbekannt bei einem Serverfehler im Manager', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('kaputt', { status: 500 })))
    expect(await fetchMaintenance()).toBeNull()
  })
})
