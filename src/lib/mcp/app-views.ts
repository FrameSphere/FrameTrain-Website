import { createHash } from 'crypto'
import type { CallToolResult, ManifestTool } from './types'
import { CARD_HTML } from './app-card-html'

// ─── MCP Apps: zwei Karten im Chat (Spezifikation 2026-01-26) ────────────────
//
// Bewusst nur zwei: laufendes Training und Loss-Kurve. Alles andere bleibt Text
// oder passiert in der Desktop-App. Die Karten haengen an eigenen Werkzeugen und
// nicht an training_status: das wird oft mehrmals abgefragt, und jede Abfrage
// wuerde sonst eine neue Karte in den Chat setzen.
// Daten kommen aus vorhandenen App-Werkzeugen, deshalb ohne App-Release.

export const UI_MIME = 'text/html;profile=mcp-app'
export const TRAINING_VIEW_TOOL = 'training_live_view'
export const CHART_VIEW_TOOL = 'analysis_chart_view'
// Bei jeder Aenderung der Oberflaeche die Version erhoehen: Clients cachen nach URI.
// Aeltere Versionen bleiben lesbar, damit Karten in alten Chats weiter laden.
const TRAINING_URI = 'ui://frametrain/training-live-v2.html'
const CHART_URI = 'ui://frametrain/loss-chart-v2.html'
const KNOWN_URI = /^ui:\/\/frametrain\/(training-live|loss-chart)-v[12]\.html$/
export const MAX_POINTS = 120

type Json = Record<string, unknown>
export type CallApp = (tool: string, args: Json) => Promise<CallToolResult>

/** Zusatz zur Server-Anleitung fuer Clients mit Karten. */
export const VIEW_INSTRUCTIONS =
  ' training_live_view opens one self-updating card for a running training, so repeated status calls are not needed ' +
  'while the user follows it. analysis_chart_view shows the loss curve of a trained version. Other results are plain text; ' +
  'labeling, the Dataset Builder and settings are handled in the desktop app. system_status names the setup step that is ' +
  'missing when FrameTrain is not reachable. After a finished training, useful things to offer the user are the loss curve ' +
  'and trying the new model on an example of their own.'

const VIEW_TOOLS: (ManifestTool & { needs: string[] })[] = [
  {
    name: TRAINING_VIEW_TOOL,
    title: 'Live training view',
    description:
      'Opens a card in the chat that follows a training run: epoch, step, loss curve, time left and a stop button. ' +
      'The card updates itself until the run ends, so one card covers the whole run. Without job_id it shows the current training.',
    inputSchema: {
      type: 'object',
      properties: { job_id: { type: 'string', description: 'Training job id. Default: current training.' } },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    _meta: { ui: { resourceUri: TRAINING_URI } },
    needs: ['training_status'],
  },
  {
    name: CHART_VIEW_TOOL,
    title: 'Loss curve view',
    description:
      'Opens a card in the chat with the training and validation loss curve of a trained version, its best validation step and key figures. ' +
      'Suited to questions about the course of a finished training or overfitting.',
    inputSchema: {
      type: 'object',
      properties: { version_id: { type: 'string', description: 'Trained version id.' } },
      required: ['version_id'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    _meta: { ui: { resourceUri: CHART_URI } },
    needs: ['analysis_logs', 'analysis_metrics'],
  },
]

export function isViewTool(name: string): boolean {
  return VIEW_TOOLS.some((t) => t.name === name)
}

/** Karten-Werkzeuge, deren Datenquellen die verbundene App anbietet. */
export function viewToolsFor(appTools: string[]): ManifestTool[] {
  const have = new Set(appTools)
  return VIEW_TOOLS.filter((t) => t.needs.every((n) => have.has(n))).map(({ needs: _needs, ...tool }) => tool)
}

export function listViewResources() {
  return [
    { uri: TRAINING_URI, name: 'training_live', title: 'Live training', mimeType: UI_MIME },
    { uri: CHART_URI, name: 'loss_chart', title: 'Loss curve', mimeType: UI_MIME },
  ]
}

/** Claude verlangt eine eigene Sandbox-Domain, abgeleitet aus der Server-URL. */
export function claudeUiDomain(serverUrl: string): string {
  return `${createHash('sha256').update(serverUrl).digest('hex').slice(0, 32)}.claudemcpcontent.com`
}

export function readViewResource(uri: string, serverUrl: string) {
  if (!KNOWN_URI.test(uri)) return null
  // Kein csp-Feld: die Karte laedt nichts nach, es gilt die strengste Vorgabe.
  return {
    contents: [{ uri, mimeType: UI_MIME, text: CARD_HTML, _meta: { ui: { domain: claudeUiDomain(serverUrl), prefersBorder: true } } }],
  }
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const obj = (v: unknown): Json | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Json) : null)
const str = (v: unknown): string | null => (typeof v === 'string' && v ? v : null)
const round = (v: number | null) => (v === null ? null : Number(v.toPrecision(5)))

export interface LossPoint { step: number; epoch: number | null; train: number | null; val: number | null }

/** Verlauf ausduennen. Erster, letzter und alle Punkte mit Val-Loss bleiben, soweit Platz ist. */
export function toPoints(entries: unknown, max = MAX_POINTS): LossPoint[] {
  if (!Array.isArray(entries)) return []
  const all: LossPoint[] = []
  for (const e of entries) {
    const o = obj(e)
    const step = num(o?.step)
    if (!o || step === null) continue
    const train = round(num(o.train_loss))
    const val = round(num(o.val_loss))
    if (train === null && val === null) continue
    all.push({ step, epoch: num(o.epoch), train, val })
  }
  if (all.length <= max) return all
  const keep = new Set<number>([0, all.length - 1])
  const vals = all.flatMap((p, i) => (p.val !== null ? [i] : []))
  if (vals.length <= max / 2) vals.forEach((i) => keep.add(i))
  const slots = max - keep.size
  for (let k = 0; k < slots; k++) keep.add(Math.round((k * (all.length - 1)) / Math.max(1, slots - 1)))
  return all.filter((_, i) => keep.has(i))
}

/** Restzeit; aeltere App-Versionen liefern eta_seconds nicht mit. */
function eta(sc: Json, job: Json | null, p: Json | null, now: number): number | null {
  const given = num(sc.eta_seconds)
  if (given !== null) return given
  const pct = num(p?.progress_percent)
  const start = Date.parse(str(job?.started_at) ?? '')
  if (job?.status !== 'running' || pct === null || pct < 2 || pct >= 100 || !(now > start)) return null
  return Math.round((((now - start) / 1000) * (100 - pct)) / pct)
}

export function trainingData(raw: CallToolResult, now = Date.now()): Json {
  const sc = raw.structuredContent ?? {}
  const job = obj(sc.job)
  const live = obj(sc.live)
  const p = obj(job?.progress) ?? obj(live?.last_progress)
  return {
    view: 'training',
    job: job && {
      id: str(job.id), status: str(job.status) ?? 'unknown', model: str(job.model_name), dataset: str(job.dataset_name),
      error: typeof job.error === 'string' ? job.error.slice(0, 300) : null, started_at: str(job.started_at),
    },
    progress: p && {
      epoch: num(p.epoch), total_epochs: num(p.total_epochs), step: num(p.step), total_steps: num(p.total_steps),
      percent: num(p.progress_percent), train_loss: round(num(p.train_loss)), val_loss: round(num(p.val_loss)),
    },
    eta_seconds: eta(sc, job, p, now),
  }
}

/** Fuehrt ein Karten-Werkzeug aus. Fehler der App (offline, Abo …) gehen unveraendert als Text durch. */
export async function callViewTool(name: string, args: Json, callApp: CallApp): Promise<CallToolResult> {
  if (name === TRAINING_VIEW_TOOL) {
    const jobId = str(args.job_id)
    const raw = await callApp('training_status', { ...(jobId ? { job_id: jobId } : {}), log_lines: 0 })
    if (raw.isError) return raw
    const data = trainingData(raw)
    const base = raw.content.find((c) => typeof c.text === 'string')?.text ?? ''
    const done = (data.job as Json | null)?.status === 'completed'
    const text = done
      ? `${base} The run is finished. The loss curve and a test with the user's own example are available as next steps.`
      : data.job ? `${base} The card in the chat keeps updating until the run ends.` : base || 'No training is running.'
    return { content: [{ type: 'text', text }], structuredContent: data }
  }
  const versionId = str(args.version_id)
  if (!versionId) return { content: [{ type: 'text', text: 'version_id is required.' }], isError: true }
  const [logs, metrics, version] = await Promise.all([
    callApp('analysis_logs', { version_id: versionId, limit: 1000 }),
    callApp('analysis_metrics', { version_id: versionId }),
    // Nur fuer die Ueberschrift; fehlt das Werkzeug, bleibt sie allgemein.
    callApp('analysis_version_details', { version_id: versionId }).catch(() => null),
  ])
  if (logs.isError) return logs
  const title = version && !version.isError ? str(obj(version.structuredContent?.details)?.version_name) : null
  const points = toPoints(logs.structuredContent?.entries)
  const s = (metrics.isError ? null : obj(metrics.structuredContent?.summary)) ?? {}
  const withVal = points.filter((p) => p.val !== null)
  const best = withVal.length ? withVal.reduce((a, b) => ((b.val as number) < (a.val as number) ? b : a)) : null
  const last = withVal[withVal.length - 1] ?? null
  const summary = {
    final_train_loss: round(num(s.final_train_loss)), final_val_loss: last?.val ?? round(num(s.final_val_loss)),
    best_val_loss: best?.val ?? null, best_step: best?.step ?? null, best_epoch: best?.epoch ?? null,
    epochs: num(s.epochs), duration_seconds: num(s.duration_seconds), overfitting_hint: s.overfitting_hint === true,
  }
  if (!points.length) {
    return { content: [{ type: 'text', text: 'No loss history is stored for this version.' }], structuredContent: { view: 'chart', title, points, summary } }
  }
  const text =
    `Loss curve${title ? ` of ${title}` : ''} shown in the chat (${points.length} points). Final train loss ${summary.final_train_loss ?? '?'}, ` +
    `final validation loss ${summary.final_val_loss ?? 'none'}, best validation loss ${summary.best_val_loss ?? 'none'}` +
    `${best ? ` at step ${best.step}${best.epoch !== null ? ` (epoch ${best.epoch})` : ''}` : ''}.` +
    `${summary.overfitting_hint ? ' The validation loss ended more than 10% above its best value, a sign of overfitting.' : ''}`
  return { content: [{ type: 'text', text }], structuredContent: { view: 'chart', title, points, summary } }
}
