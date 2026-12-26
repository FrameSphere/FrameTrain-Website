'use client'

import { useTranslations } from 'next-intl'
import { ArrowRight, Check } from 'lucide-react'
import { Link } from '@/i18n/navigation'
import { ClaudeDirectoryLink } from './ClaudeDirectoryLink'

export interface SetupState {
  /** App hat sich schon einmal mit Fernzugriff gemeldet */
  appSeen: boolean
  appOnline: boolean
  connected: boolean
  used: boolean
}

/** Einrichtung in vier Schritten; blendet sich aus, sobald alles erledigt ist. */
export function SetupChecklist({ state }: { state: SetupState }) {
  const t = useTranslations('AiConnections.setup')
  const steps = [
    { key: 'install', done: state.appSeen },
    // Nach der ersten Anfrage ist die Einrichtung erledigt, auch wenn die App gerade zu ist
    { key: 'online', done: state.appOnline || (state.connected && state.used) },
    { key: 'connect', done: state.connected },
    { key: 'first', done: state.used },
  ] as const
  const current = steps.findIndex((s) => !s.done)
  if (current < 0) return null
  const doneCount = steps.filter((s) => s.done).length

  return (
    <section className="ft-card mb-6" aria-labelledby="setup-title">
      <div className="flex items-baseline justify-between gap-4 mb-5">
        <h2 id="setup-title" className="text-[22px] leading-tight font-semibold tracking-tight text-ink m-0">{t('heading')}</h2>
        <span className="ft-data text-ink-faint whitespace-nowrap">{t('progress', { done: doneCount, total: steps.length })}</span>
      </div>
      <ol className="m-0 p-0 list-none space-y-4">
        {steps.map((s, i) => (
          <li key={s.key} className="flex gap-3" aria-current={i === current ? 'step' : undefined}>
            <span
              className={`flex items-center justify-center w-6 h-6 rounded-pill border flex-shrink-0 ft-data ${
                s.done ? 'bg-indigo-soft border-transparent text-indigo-text' : i === current ? 'border-indigo-text text-ink' : 'border-line text-ink-faint'
              }`}
            >
              {s.done ? <Check className="w-3.5 h-3.5" strokeWidth={2} aria-label={t('done')} /> : i + 1}
            </span>
            <div className="min-w-0">
              <p className={`m-0 text-[15px] leading-6 ${i === current ? 'font-semibold text-ink' : 'text-ink-muted'}`}>{t(`steps.${s.key}.title`)}</p>
              {i === current && (
                <>
                  <p className="m-0 mt-1 text-sm text-ink-muted">{t(`steps.${s.key}.text`)}</p>
                  {s.key === 'install' && (
                    <Link href="/download" className="ft-btn ft-btn--primary ft-btn--sm mt-3">
                      {t('steps.install.cta')}
                      <ArrowRight className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
                    </Link>
                  )}
                  {s.key === 'connect' && (
                    <ClaudeDirectoryLink from="dashboard_setup" className="ft-btn ft-btn--primary ft-btn--sm mt-3">
                      {t('steps.connect.cta')}
                      <ArrowRight className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
                    </ClaudeDirectoryLink>
                  )}
                </>
              )}
            </div>
          </li>
        ))}
      </ol>
    </section>
  )
}
