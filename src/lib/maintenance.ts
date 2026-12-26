// ─── Wartungsmodus ────────────────────────────────────────────────────────────
//
// Geschaltet wird im Manager (Seite „FrameTrain“). Der Zustand liegt bewusst
// dort und nicht in unserer Datenbank: So erscheint der Hinweis auch, wenn
// gerade die Datenbank der Website gewartet wird.

export type MaintenanceState = { active: boolean; since: string | null }

export const NO_MAINTENANCE: MaintenanceState = { active: false, since: null }

export const MAINTENANCE_SOURCE_URL =
  process.env.MAINTENANCE_STATUS_URL ||
  'https://webcontrol-hq-api.karol-paschek.workers.dev/api/maintenance/frametrain'

/** Nur ein eindeutiges `active: true` schaltet den Banner ein. */
export function parseMaintenance(data: unknown): MaintenanceState {
  if (!data || typeof data !== 'object') return NO_MAINTENANCE
  const { active, since } = data as Record<string, unknown>
  if (active !== true) return NO_MAINTENANCE
  const valid = typeof since === 'string' && !Number.isNaN(Date.parse(since))
  return { active: true, since: valid ? (since as string) : null }
}

/** Fragt den Manager ab. Wirft nie; `null` = Stand unbekannt (Manager nicht erreichbar). */
export async function fetchMaintenance(): Promise<MaintenanceState | null> {
  try {
    const res = await fetch(MAINTENANCE_SOURCE_URL, {
      cache: 'no-store',
      signal: AbortSignal.timeout(3000),
    })
    // 404: Der Manager kennt den Schalter (noch) nicht – also keine Wartung.
    if (res.status === 404) return NO_MAINTENANCE
    if (!res.ok) return null
    return parseMaintenance(await res.json())
  } catch {
    return null
  }
}
