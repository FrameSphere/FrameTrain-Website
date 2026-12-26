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

export function hasBrowserLogin(version: string | null | undefined): boolean {
  const m = /^v?(\d+)\.(\d+)\.(\d+)/.exec(version || '')
  if (!m) return false
  const have = m.slice(1).map(Number)
  for (let i = 0; i < 3; i++) if (have[i] !== BROWSER_LOGIN_SINCE[i]) return have[i] > BROWSER_LOGIN_SINCE[i]
  return true
}
