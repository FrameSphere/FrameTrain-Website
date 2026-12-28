import { Check, Download } from 'lucide-react'

/**
 * App-Symbol auf /start: atmet ruhig, beim Laden läuft der Ring einmal herum
 * und das Häkchen klappt auf. Nur Schmuck, der Zustand steht am Knopf.
 */
export function AppOrb({ state }: { state: 'idle' | 'busy' | 'started' }) {
  return (
    <div className={`ft-orb ft-orb--${state} mx-auto mb-7`} aria-hidden="true">
      <svg viewBox="0 0 120 120" className="absolute inset-0 w-full h-full -rotate-90">
        <circle cx="60" cy="60" r="56" fill="none" stroke="var(--line)" strokeWidth="3" />
        <circle className="ft-orb__ring" cx="60" cy="60" r="56" fill="none" stroke="var(--output)" strokeWidth="4" strokeLinecap="round" pathLength={100} />
      </svg>
      {/* eslint-disable-next-line @next/next/no-img-element -- SVG-Logo */}
      <img src="/brand/frametrain-icon-indigo.svg" alt="" width={64} height={64} className="ft-orb__icon" />
      <span className="ft-orb__badge">
        {state === 'started' ? <Check className="w-4 h-4" strokeWidth={3} /> : <Download className="w-4 h-4" strokeWidth={2} />}
      </span>
    </div>
  )
}

/**
 * Was schon geschafft ist und was noch kommt: zwei Häkchen, die laufende
 * Einrichtung und ganz zuletzt das Konto.
 */
export function SetupProgress({ steps, doneLabel }: { steps: { title: string; text: string }[]; doneLabel: string }) {
  const active = steps.length - 2
  return (
    <ol className="m-0 mt-8 p-5 sm:p-6 list-none rounded-lg border border-line bg-surface">
      {steps.map((s, i) => (
        <li key={s.title} aria-current={i === active ? 'step' : undefined} className="relative flex gap-4 pb-6 last:pb-0">
          {i < steps.length - 1 && (
            <span className={`absolute left-[15px] top-8 bottom-0 w-0.5 ${i < active ? 'bg-indigo-button' : 'bg-line'}`} aria-hidden="true" />
          )}
          <span
            style={{ animationDelay: `${300 + i * 180}ms` }}
            className={`ft-step-dot relative flex-none w-8 h-8 rounded-pill flex items-center justify-center text-[14px] font-semibold ${
              i < active ? 'bg-indigo-button text-on-indigo' : i === active ? 'ft-step-dot--active bg-output text-on-output' : 'border border-line-strong text-ink-muted'
            }`}
            aria-hidden="true"
          >
            {i < active ? <Check className="w-4 h-4" strokeWidth={3} /> : i + 1}
          </span>
          <div className="min-w-0 flex-1 pt-0.5">
            <p className={`m-0 text-[17px] leading-7 font-semibold ${i > active ? 'text-ink-muted' : 'text-ink'}`}>
              {s.title}
              {i < active && <span className="sr-only"> ({doneLabel})</span>}
            </p>
            <p className="m-0 mt-0.5 text-[15px] leading-6 text-ink-muted">{s.text}</p>
            {i === active && (
              <span className="ft-setup-bar mt-3" aria-hidden="true">
                <span />
              </span>
            )}
          </div>
        </li>
      ))}
    </ol>
  )
}
