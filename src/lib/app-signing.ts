/**
 * Ist der Installer für dieses System gültig signiert?
 *
 * Solange `false`, zeigt der Startweg (/start) die nötigen Zusatzschritte:
 * Terminal-Befehl am Mac, SmartScreen-Hinweis unter Windows. Erst auf `true`
 * stellen, wenn ein Release mit signierter (Mac: auch notarisierter) App
 * veröffentlicht ist – dann verschwinden die Schritte von selbst.
 */
export const APP_SIGNED = {
  mac: false,
  windows: false,
} as const

/** Ab dieser App-Version meldet man sich über den Browser an (docs/desktop-login-contract.md). */
const BROWSER_LOGIN_SINCE = [1, 13, 0]
/** Ab dieser App-Version öffnen frametrain://-Links die App. */
const APP_LINK_SINCE = [1, 14, 0]
/** Ab dieser App-Version ist das Mac-Paket vollständig (ad hoc) signiert: macOS bietet „Dennoch öffnen“ an. */
const MAC_OPEN_ANYWAY_SINCE = [1, 15, 1]

function atLeast(version: string | null | undefined, since: number[]): boolean {
  const m = /^v?(\d+)\.(\d+)\.(\d+)/.exec(version || '')
  if (!m) return false
  const have = m.slice(1).map(Number)
  for (let i = 0; i < 3; i++) if (have[i] !== since[i]) return have[i] > since[i]
  return true
}

export const hasBrowserLogin = (version: string | null | undefined) => atLeast(version, BROWSER_LOGIN_SINCE)
export const opensByLink = (version: string | null | undefined) => atLeast(version, APP_LINK_SINCE)
export const macOpensAnyway = (version: string | null | undefined) => atLeast(version, MAC_OPEN_ANYWAY_SINCE)

/** Ist an diesem Computer eine App angemeldet, die der Link öffnen kann? */
export const canOpenApp = (devices: { os: string | null; appVersion: string | null }[], os: string | null) =>
  !!os && devices.some((d) => d.os === os && opensByLink(d.appVersion))
