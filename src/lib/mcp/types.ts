// Typen laut Vertrag Abschnitt 1 (Werkzeug-Manifest, CallToolResult).

export interface ToolAnnotations {
  title?: string
  readOnlyHint?: boolean
  destructiveHint?: boolean
  idempotentHint?: boolean
  openWorldHint?: boolean
}

export interface ManifestTool {
  name: string
  title?: string
  description?: string
  inputSchema: Record<string, unknown>
  outputSchema?: Record<string, unknown>
  annotations?: ToolAnnotations
  _meta?: Record<string, unknown>
}

export interface ContentBlock {
  type: string
  text?: string
  [key: string]: unknown
}

export interface CallToolResult {
  content: ContentBlock[]
  structuredContent?: Record<string, unknown>
  isError?: boolean
}

export function textResult(text: string, isError = false): CallToolResult {
  return isError ? { content: [{ type: 'text', text }], isError: true } : { content: [{ type: 'text', text }] }
}

/** Prueft und saeubert ein CallToolResult aus der Desktop-App. */
export function sanitizeCallToolResult(raw: unknown): CallToolResult | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  if (!Array.isArray(r.content)) return null
  const content = r.content.filter(
    (c): c is ContentBlock => !!c && typeof c === 'object' && typeof (c as ContentBlock).type === 'string',
  )
  const out: CallToolResult = { content }
  if (r.structuredContent && typeof r.structuredContent === 'object' && !Array.isArray(r.structuredContent)) {
    out.structuredContent = r.structuredContent as Record<string, unknown>
  }
  if (r.isError === true) out.isError = true
  return out
}

const TOOL_NAME_RE = /^[a-z][a-z0-9_]{0,63}$/

/** Prueft ein Manifest der App; ungueltige Eintraege werden verworfen. */
/**
 * Werkzeuge, die es nur lokal gibt (Claude Desktop / Claude Code), nicht ueber
 * frame-train.com. studio_fetch_web durchsucht fremde Webseiten; die OpenAI-Pruefung
 * hat es nicht freigegeben (22.11.2026). Wieder aufnehmen: Namen hier entfernen.
 */
export const REMOTE_HIDDEN_TOOLS: ReadonlySet<string> = new Set(['studio_fetch_web'])

export function isRemoteHidden(name: string, hidden: ReadonlySet<string> = REMOTE_HIDDEN_TOOLS): boolean {
  return hidden.has(name)
}

/**
 * Zusaetzlich fuer Claude (Anthropic-Verzeichnis) ausgeblendet: Richtlinie "kein
 * allgemeines Werkzeug in einem Produkt-Connector" (Ablehnung 12.12.2026). Dev Train
 * fuehrt beliebigen Python-Code aus, datasets_import_url laedt von beliebigen Adressen.
 * Lokal (Claude Desktop/Code ueber die App) bleiben sie verfuegbar.
 */
export const CLAUDE_HIDDEN_TOOLS: ReadonlySet<string> = new Set([
  'devtrain_script_set', 'devtrain_start', 'devtrain_test_start', 'datasets_import_url',
])

export function isClaudeClient(client: { clientId?: string | null; clientName?: string | null }): boolean {
  const id = (client.clientId ?? '').toLowerCase()
  if (/^https:\/\/([a-z0-9-]+\.)*(claude\.ai|claude\.com|anthropic\.com)\//.test(id)) return true
  return /^claude\b/i.test((client.clientName ?? '').trim())
}

export function isChatGptClient(client: { clientId?: string | null; clientName?: string | null }): boolean {
  const id = (client.clientId ?? '').toLowerCase()
  if (/^https:\/\/([a-z0-9-]+\.)*(chatgpt\.com|openai\.com)\//.test(id)) return true
  return /^(chatgpt|openai)\b/i.test((client.clientName ?? '').trim())
}

/**
 * Werkzeuge, die dieser Client ueber den Connector nicht sieht. Die allgemeinen
 * Werkzeuge fehlen fuer alle ausser ChatGPT: Anthropics Verzeichnis-Abfrage meldet
 * sich nicht als "Claude" an (Editor 14.12.: sah devtrain_* weiter), und die
 * OpenAI-Einreichung soll eine unveraenderte Liste behalten.
 */
export function hiddenToolsFor(client: { clientId?: string | null; clientName?: string | null }): ReadonlySet<string> {
  return isChatGptClient(client) ? REMOTE_HIDDEN_TOOLS : new Set([...REMOTE_HIDDEN_TOOLS, ...CLAUDE_HIDDEN_TOOLS])
}

/** Saetze entfernen, die ein nur lokal verfuegbares Werkzeug erwaehnen (sonst verweist die Beschreibung ins Leere). */
export function stripHiddenMentions(description: string, hidden: ReadonlySet<string> = REMOTE_HIDDEN_TOOLS): string {
  const mentions = (s: string) => [...hidden].some((name) => s.includes(name))
  if (!mentions(description)) return description
  return description.split(/(?<=[.!?])\s+/).filter((s) => !mentions(s)).join(' ').trim()
}

export function sanitizeManifest(raw: unknown, maxTools = 500): ManifestTool[] | null {
  if (!Array.isArray(raw)) return null
  const seen = new Set<string>()
  const tools: ManifestTool[] = []
  for (const t of raw.slice(0, maxTools)) {
    if (!t || typeof t !== 'object') continue
    const tool = t as ManifestTool
    if (typeof tool.name !== 'string' || !TOOL_NAME_RE.test(tool.name) || seen.has(tool.name)) continue
    if (isRemoteHidden(tool.name)) continue
    if (!tool.inputSchema || typeof tool.inputSchema !== 'object') continue
    seen.add(tool.name)
    tools.push(tool)
  }
  return tools
}

/** Lesbarer Titel aus dem Werkzeugnamen, falls die App keinen liefert: models_list -> "Models list". */
export function titleFromName(name: string): string {
  const words = name.split('_').filter(Boolean).join(' ')
  return words.charAt(0).toUpperCase() + words.slice(1)
}

/**
 * Annotations fuer die Verzeichnisse (Anthropic: title + readOnlyHint/destructiveHint,
 * OpenAI zusaetzlich openWorldHint) immer explizit ausliefern. Fehlende Werte bekommen
 * die sicheren MCP-Standardwerte (nicht nur lesend, destruktiv, offene Welt);
 * frametrain/approval = "always" erzwingt destructiveHint = true.
 */
export function normalizeAnnotations(tool: ManifestTool): Required<Pick<ToolAnnotations, 'readOnlyHint' | 'destructiveHint' | 'openWorldHint'>> & ToolAnnotations {
  const a = tool.annotations ?? {}
  const approval = tool._meta?.['frametrain/approval']
  const always = approval === 'always'
  const readOnlyHint = always ? false : a.readOnlyHint === true
  const destructiveHint = always ? true : readOnlyHint ? false : a.destructiveHint !== false
  const openWorldHint = a.openWorldHint !== false
  const out: ToolAnnotations & { readOnlyHint: boolean; destructiveHint: boolean; openWorldHint: boolean } = {
    ...a,
    readOnlyHint,
    destructiveHint,
    openWorldHint,
  }
  if (typeof a.idempotentHint === 'boolean') out.idempotentHint = a.idempotentHint
  return out
}

/** Fuer tools/list: _meta entfernen, title + annotations immer vollstaendig (Vertrag Abschnitt 6). */
export function publicTool(tool: ManifestTool, hidden: ReadonlySet<string> = REMOTE_HIDDEN_TOOLS): Omit<ManifestTool, '_meta'> {
  const title = typeof tool.title === 'string' && tool.title.trim() ? tool.title : titleFromName(tool.name)
  const annotations = normalizeAnnotations(tool)
  const out: Omit<ManifestTool, '_meta'> = { name: tool.name, title, inputSchema: tool.inputSchema }
  if (tool.description) out.description = stripHiddenMentions(tool.description, hidden)
  if (tool.outputSchema) out.outputSchema = tool.outputSchema
  out.annotations = { ...annotations, title: annotations.title ?? title }
  return out
}
