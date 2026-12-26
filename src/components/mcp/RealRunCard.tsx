import { getTranslations } from 'next-intl/server'

// Messwerte eines echten Laufs (train_09817e303039, 20.12.2026): SmolLM2-135M-Instruct
// auf "llm-kategorien", 20 Epochen, 140 Schritte, 43 s auf einem Mac, aus Claude gestartet.
// [Schritt, Train-Loss, Val-Loss] – nicht glaetten oder schoenen.
const RUN: [number, number, number][] = [
  [7, 3.0245, 1.4871], [14, 0.6953, 0.3475], [21, 0.3728, 0.4283], [28, 0.3003, 0.3645], [35, 0.2833, 0.2823],
  [42, 0.2736, 0.2799], [49, 0.2686, 0.2837], [56, 0.2637, 0.2886], [63, 0.2526, 0.2834], [70, 0.2553, 0.2959],
  [77, 0.2517, 0.2897], [84, 0.2498, 0.2905], [91, 0.2522, 0.2974], [98, 0.25, 0.29], [105, 0.2515, 0.3068],
  [112, 0.2444, 0.2948], [119, 0.2523, 0.2991], [126, 0.2462, 0.2955], [133, 0.2469, 0.2945], [140, 0.2485, 0.299],
]
const W = 480, H = 150, L = 30, R = 8, T = 8, B = 20, Y_MAX = 3.2
const x = (s: number) => L + ((s - 7) / 133) * (W - L - R)
const y = (v: number) => T + (1 - v / Y_MAX) * (H - T - B)
const line = (k: 1 | 2) => RUN.map((p, i) => `${i ? 'L' : 'M'}${x(p[0]).toFixed(1)} ${y(p[k]).toFixed(1)}`).join('')

/** Nachbau der Live-Trainingskarte aus dem Claude-Chat, mit echten Werten. */
export async function RealRunCard({ locale }: { locale: string }) {
  const t = await getTranslations({ locale, namespace: 'Landing.aiConnect.window.card' })
  const n = (v: number, d = 4) => new Intl.NumberFormat(locale, { minimumFractionDigits: d, maximumFractionDigits: d }).format(v)
  const stats = [
    [t('epoch'), '20 / 20'],
    [t('train'), n(0.2485)],
    [t('val'), n(0.299)],
    [t('duration'), '43 s'],
  ]
  return (
    <div className="rounded-md border border-line bg-bg p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="m-0 text-[15px] leading-5 font-semibold text-ink break-words">SmolLM2-135M-Instruct</p>
          <p className="m-0 mt-0.5 text-[13px] leading-5 text-ink-faint">llm-kategorien</p>
        </div>
        <span className="ft-data px-2 py-0.5 rounded-pill bg-surface-raised text-success whitespace-nowrap">{t('state')}</span>
      </div>
      <dl className="m-0 mt-4 grid grid-cols-2 sm:grid-cols-4 gap-2">
        {stats.map(([label, value]) => (
          <div key={label} className="rounded-sm bg-surface-raised px-3 py-2">
            <dt className="text-[12px] leading-4 text-ink-faint">{label}</dt>
            <dd className="m-0 mt-0.5 text-[15px] leading-5 text-ink tabular-nums whitespace-nowrap">{value}</dd>
          </div>
        ))}
      </dl>
      <svg viewBox={`0 0 ${W} ${H}`} className="block w-full h-auto mt-4" role="img" aria-label={t('aria')}>
        {[0, 1, 2, 3].map((v) => (
          <g key={v}>
            <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="var(--line)" />
            <text x={L - 8} y={y(v) + 4} textAnchor="end" fontSize="11" fill="var(--ink-faint)">{v}</text>
          </g>
        ))}
        {[7, 70, 140].map((s) => (
          <text key={s} x={x(s)} y={H - 4} textAnchor={s === 7 ? 'start' : s === 140 ? 'end' : 'middle'} fontSize="11" fill="var(--ink-faint)">{s}</text>
        ))}
        <path d={line(2)} fill="none" stroke="var(--indigo-text)" strokeWidth="2" strokeDasharray="5 4" strokeLinejoin="round" />
        <path d={line(1)} fill="none" stroke="var(--output)" strokeWidth="2" strokeLinejoin="round" />
      </svg>
      <p className="m-0 mt-2 flex flex-wrap gap-x-4 text-[12px] leading-5 text-ink-faint">
        <span><span className="inline-block w-3.5 border-t-2 border-output align-middle mr-1.5" aria-hidden="true" />{t('train')}</span>
        <span><span className="inline-block w-3.5 border-t-2 border-dashed border-indigo-text align-middle mr-1.5" aria-hidden="true" />{t('val')}</span>
        <span className="ml-auto">{t('steps')}</span>
      </p>
    </div>
  )
}
