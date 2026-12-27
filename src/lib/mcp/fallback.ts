import { sanitizeManifest, type ManifestTool } from './types'
import defaultManifest from './default-manifest.json'

// Werkzeugliste, solange sich noch keine App des Nutzers gemeldet hat. Claude merkt
// sich die Liste vom Verbinden: Bekam es dort nur system_status, fehlten alle anderen
// Werkzeuge auch dann noch, als die App laengst online war (27.12.2026). Darum gleich
// die volle Liste; Aufrufe ohne App beantwortet callTool mit dem naechsten Schritt.
// Stand: App 1.15.0 (frametrain-desktop --mcp-stdio, tools/list).
export const FALLBACK_TOOLS: ManifestTool[] = sanitizeManifest(defaultManifest) ?? []
