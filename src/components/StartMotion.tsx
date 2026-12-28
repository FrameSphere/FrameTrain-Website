import { Check, Download, Mail } from 'lucide-react'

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

/** Womit die Anmeldung im Browser geht. Nur Hinweis, gewaehlt wird auf der Website. */
export function SignInWays({ label, email }: { label: string; email: string }) {
  return (
    <ul className="m-0 mt-3 p-0 list-none flex flex-wrap gap-x-5 gap-y-2 text-[14px] leading-5 font-medium text-ink" aria-label={label}>
      <li className="flex items-center gap-2">
        <svg className="w-[18px] h-[18px] flex-none" viewBox="0 0 24 24" aria-hidden="true">
          <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
          <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
          <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
          <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
        </svg>
        Google
      </li>
      <li className="flex items-center gap-2">
        <svg className="w-[18px] h-[18px] flex-none" viewBox="0 0 24 24" aria-hidden="true">
          <path fill="currentColor" d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0 0 24 12c0-6.63-5.37-12-12-12z" />
        </svg>
        GitHub
      </li>
      <li className="flex items-center gap-2">
        <Mail className="w-[18px] h-[18px] flex-none" strokeWidth={1.75} aria-hidden="true" />
        {email}
      </li>
    </ul>
  )
}

/**
 * Was schon geschafft ist und was noch kommt: zwei Häkchen, die laufende
 * Einrichtung und ganz zuletzt das Konto.
 */
export function SetupProgress({ steps, doneLabel, ways }: { steps: { title: string; text: string }[]; doneLabel: string; ways: { label: string; email: string } }) {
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
            {i === steps.length - 1 && <SignInWays {...ways} />}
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
