import { describe, expect, it, vi } from 'vitest'
import { callViewTool, claudeUiDomain, listViewResources, MAX_POINTS, mergeProgress, readViewResource, versionOfRun, toPoints, trainingData, UI_MIME, viewToolsFor } from '../app-views'
import { CARD_HTML } from '../app-card-html'
import { dispatchJsonRpc, type McpHandlers } from '../jsonrpc'
import type { CallToolResult } from '../types'

const ok = (structuredContent: Record<string, unknown>, text = 'ok'): CallToolResult => ({ content: [{ type: 'text', text }], structuredContent })
const job = {
  id: 'train_1', status: 'running', model_name: 'YOLOv8n', dataset_name: 'Fruit', output_path: '/Users/x/secret',
  started_at: '2026-12-20T07:00:00Z', progress: { epoch: 2, total_epochs: 10, step: 210, total_steps: 1050, progress_percent: 20, train_loss: 4.123456, val_loss: null },
}

describe('view tools', () => {
  it('lists only views the connected app can feed, each with an existing resource', () => {
    expect(viewToolsFor([])).toEqual([])
    expect(viewToolsFor(['training_status']).map((t) => t.name)).toEqual(['training_live_view'])
    const all = viewToolsFor(['training_status', 'analysis_logs', 'analysis_metrics'])
    expect(all).toHaveLength(2)
    for (const t of all) {
      expect(t).not.toHaveProperty('needs')
      const uri = (t._meta as { ui: { resourceUri: string } }).ui.resourceUri
      expect(readViewResource(uri, 'https://frame-train.com/api/mcp')?.contents[0].mimeType).toBe(UI_MIME)
    }
    expect(listViewResources()).toHaveLength(2)
    expect(readViewResource('ui://other/x.html', 'x')).toBeNull()
    expect(readViewResource('ui://frametrain/training-live-v1.html', 'x')).not.toBeNull()
    expect(readViewResource('ui://frametrain/training-live-v2.html', 'x')).not.toBeNull()
  })

  it('derives the sandbox domain like the Claude docs example', () => {
    expect(claudeUiDomain('https://example.com/mcp')).toBe('c3d80a4ed901ee05b21755a88273b4a4.claudemcpcontent.com')
  })

  it('training view passes the job id, hides paths and estimates the time left', async () => {
    const app = vi.fn(async () => ok({ job }, 'Training train_1: running.'))
    const r = await callViewTool('training_live_view', { job_id: 'train_1' }, app)
    expect(app).toHaveBeenCalledWith('training_status', { job_id: 'train_1', log_lines: 0 })
    expect(JSON.stringify(r)).not.toContain('/Users/')
    expect(r.structuredContent).toMatchObject({ view: 'training', job: { id: 'train_1', model: 'YOLOv8n' }, progress: { percent: 20, train_loss: 4.1235 } })
    expect(trainingData(ok({ job }), Date.parse('2026-12-20T07:01:00Z')).eta_seconds).toBe(240)
  })

  it('no running training is a plain answer; app errors pass through unchanged', async () => {
    const none = await callViewTool('training_live_view', {}, async () => ok({ job: null }, 'No training is running.'))
    expect(none.content[0].text).toBe('No training is running.')
    const err: CallToolResult = { content: [{ type: 'text', text: 'offline' }], isError: true }
    expect(await callViewTool('training_live_view', {}, async () => err)).toBe(err)
    expect(await callViewTool('analysis_chart_view', { version_id: 'v' }, async () => err)).toBe(err)
    expect((await callViewTool('analysis_chart_view', {}, async () => err)).isError).toBe(true)
  })

  it('chart view finds the best validation step and reports overfitting in the text', async () => {
    const entries = [{ step: 1, epoch: 1, train_loss: 1, val_loss: 0.9 }, { step: 2, epoch: 2, train_loss: 0.5, val_loss: 0.4 }, { step: 3, epoch: 3, train_loss: 0.1, val_loss: 0.8 }]
    const r = await callViewTool('analysis_chart_view', { version_id: 'v' }, async (tool) =>
      tool === 'analysis_logs' ? ok({ entries }) : tool === 'analysis_version_details' ? ok({ details: { version_name: 'Smol v1', path: '/Users/x' } }) : ok({ summary: { final_train_loss: 0.1, overfitting_hint: true } }))
    expect(r.structuredContent).toMatchObject({ summary: { best_step: 2, best_epoch: 2, best_val_loss: 0.4, final_val_loss: 0.8 } })
    expect(r.content[0].text).toContain('sign of overfitting')
    expect(r.structuredContent?.title).toBe('Smol v1')
    expect(JSON.stringify(r)).not.toContain('/Users/')
  })

  it('returns the earlier points, so a reopened card does not start in the middle', async () => {
    const past = [{ step: 105, epoch: 1, train_loss: 6, val_loss: 5 }, { step: 0, epoch: 0, train_loss: 0, val_loss: null }]
    const r = await callViewTool('training_live_view', { job_id: 'train_1' },
      async () => ok({ job, live: { history: [{ step: 150, epoch: 2, train_loss: 5, val_loss: 5 }] } }), async () => past)
    expect((r.structuredContent?.points as { step: number }[]).map((p) => p.step)).toEqual([105, 150, 210])
    const broken = await callViewTool('training_live_view', {}, async () => ok({ job }), async () => { throw new Error('db') })
    expect(broken.isError).toBeUndefined()
    expect(broken.structuredContent?.points).toHaveLength(1)
  })

  it('a finished run gets its stored full curve and names the version', async () => {
    const done = { ...job, status: 'completed', model_id: 'm', completed_at: '2026-12-20T07:10:00Z' }
    const versions = [{ id: 'root', is_root: true, created_at: '2026-12-20T07:05:00Z' }, { id: 'old', created_at: '2026-12-19T07:05:00Z' }, { id: 'ver_9', created_at: '2026-12-20T07:09:59Z' }]
    const r = await callViewTool('training_live_view', {}, async (tool, a) => {
      if (tool === 'models_info') return ok({ versions })
      if (tool === 'analysis_logs') { expect(a.version_id).toBe('ver_9'); return ok({ entries: [{ step: 1, epoch: 1, train_loss: 9 }, { step: 2, epoch: 1, train_loss: 8 }] }) }
      return ok({ job: done }, 'Training train_1: completed.')
    })
    expect(r.structuredContent?.points).toHaveLength(3)
    expect(r.content[0].text).toContain('ver_9')
    expect(versionOfRun([...versions, { id: 'x', created_at: '2026-12-20T07:08:00Z' }], done.started_at, done.completed_at)).toBeNull()
    expect(mergeProgress(null, [{ step: 2, train_loss: 1 }], [{ step: 2, train_loss: 3 }])).toEqual([{ step: 2, epoch: null, train: 3, val: null }])
  })

  it('thins long histories but keeps ends and validation points', () => {
    const long = Array.from({ length: 1000 }, (_, i) => ({ step: i, train_loss: 1 / (i + 1), val_loss: i % 100 === 99 ? 0.5 : null }))
    const p = toPoints(long)
    expect(p.length).toBeLessThanOrEqual(MAX_POINTS)
    expect([p[0].step, p[p.length - 1].step]).toEqual([0, 999])
    expect(p.filter((x) => x.val !== null)).toHaveLength(10)
    expect(toPoints([{ step: 1 }, null, { step: NaN, train_loss: 1 }])).toEqual([])
  })
})

describe('card page', () => {
  it('is self-contained, never writes data as HTML, and its script parses', () => {
    expect(CARD_HTML).not.toMatch(/<(script|link|img)[^>]+(src|href)=/i)
    expect(CARD_HTML).not.toMatch(/innerHTML|insertAdjacentHTML|document\.write|eval\(|fetch\(/)
    const script = CARD_HTML.match(/<script>([\s\S]*)<\/script>/)![1]
    expect(() => new Function(script)).not.toThrow()
  })
})

describe('resources over JSON-RPC', () => {
  const base: McpHandlers = { listTools: async () => [], callTool: async () => ok({}) }
  const rpc = (method: string, h: McpHandlers, params = {}) => dispatchJsonRpc({ jsonrpc: '2.0', id: 1, method, params }, h) as Promise<Record<string, any>>
  const withViews: McpHandlers = { ...base, resources: { list: listViewResources, read: (u) => readViewResource(u, 'https://frame-train.com/api/mcp') } }

  it('announces and serves resources only where views are on', async () => {
    expect((await rpc('initialize', withViews)).result.capabilities).toHaveProperty('resources')
    expect((await rpc('initialize', base)).result.capabilities).not.toHaveProperty('resources')
    expect((await rpc('resources/list', base)).result.resources).toEqual([])
    const uri = listViewResources()[0].uri
    expect((await rpc('resources/read', withViews, { uri })).result.contents[0].text).toContain('<!DOCTYPE html>')
    expect((await rpc('resources/read', base, { uri })).error.code).toBe(-32002)
    expect((await rpc('resources/read', withViews, {})).error.code).toBe(-32602)
  })
})
