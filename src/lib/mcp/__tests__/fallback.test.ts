import { describe, expect, it } from 'vitest'
import { FALLBACK_TOOLS } from '../fallback'
import { hiddenToolsFor, isRemoteHidden } from '../types'

describe('Werkzeugliste ohne gemeldete App', () => {
  it('enthaelt die Werkzeuge der App, nicht nur den Status', () => {
    const names = FALLBACK_TOOLS.map((t) => t.name)
    expect(names).toEqual(expect.arrayContaining(['models_list', 'datasets_list', 'training_start', 'training_status']))
    expect(names.length).toBeGreaterThan(90)
  })
  it('laesst sich fuer Claude um die gesperrten Werkzeuge kuerzen', () => {
    const hidden = hiddenToolsFor({ clientName: 'Claude' })
    const names = FALLBACK_TOOLS.filter((t) => !isRemoteHidden(t.name, hidden)).map((t) => t.name)
    for (const n of ['studio_fetch_web', 'devtrain_start', 'datasets_import_url']) expect(names).not.toContain(n)
  })
})
