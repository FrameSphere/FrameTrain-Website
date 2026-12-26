'use client'

import { useEffect, useRef, useState } from 'react'
import { Wrench, X } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { NO_MAINTENANCE, parseMaintenance, type MaintenanceState } from '@/lib/maintenance'

// Schmaler Hinweis über der ganzen Website, solange im Manager der
// Wartungsmodus läuft. Seine Höhe landet in --notice-h, damit die fixierte
// Island (Header.tsx) darunter rutscht statt ihn zu verdecken.

const POLL_MS = 60_000
const DISMISS_KEY = 'ft_maintenance_dismissed'

export function MaintenanceBanner() {
  const t = useTranslations('Maintenance')
  const [state, setState] = useState<MaintenanceState>(NO_MAINTENANCE)
  const [dismissed, setDismissed] = useState<string | null>(null)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    try {
      setDismissed(window.sessionStorage.getItem(DISMISS_KEY))
    } catch {}

    let stopped = false
    const load = async () => {
      if (document.hidden) return
      try {
        const res = await fetch('/api/maintenance')
        if (!res.ok) return
        const next = parseMaintenance(await res.json())
        if (!stopped) setState(next)
      } catch {
        // Netz oder Manager gestört: letzten bekannten Stand behalten.
      }
    }
    load()
    const timer = window.setInterval(load, POLL_MS)
    document.addEventListener('visibilitychange', load)
    return () => {
      stopped = true
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', load)
    }
  }, [])

  // Weggeklickt gilt nur für diese Wartung: Bei der nächsten ist `since` neu.
  const id = state.since ?? 'active'
  const visible = state.active && dismissed !== id

  useEffect(() => {
    const el = ref.current
    if (!visible || !el) return
    const root = document.documentElement
    const observer = new ResizeObserver(() => root.style.setProperty('--notice-h', `${el.offsetHeight}px`))
    observer.observe(el)
    return () => {
      observer.disconnect()
      root.style.removeProperty('--notice-h')
    }
  }, [visible])

  const dismiss = () => {
    setDismissed(id)
    try {
      window.sessionStorage.setItem(DISMISS_KEY, id)
    } catch {}
  }

  // Die Live-Region bleibt immer im DOM, sonst lesen Screenreader den Hinweis
  // beim Einblenden nicht vor.
  return (
    <div role="status">
      {visible && (
        <>
          <div className="h-[var(--notice-h,0px)]" aria-hidden="true" />
          <div ref={ref} className="fixed inset-x-0 top-0 z-[60] border-b border-line-strong bg-surface-raised">
            <div className="mx-auto flex max-w-content items-center gap-3 px-4 py-2">
              <Wrench className="h-4 w-4 flex-none text-warning" strokeWidth={1.5} aria-hidden />
              <p className="m-0 min-w-0 flex-1 text-[13px] leading-5 text-ink-muted">
                <strong className="font-semibold text-ink">{t('title')}</strong> {t('text')}
              </p>
              <button
                type="button"
                onClick={dismiss}
                aria-label={t('close')}
                className="-mr-2 flex h-8 w-8 flex-none items-center justify-center rounded-pill text-ink-muted transition-colors duration-150 hover:bg-ghost-fill hover:text-ink"
              >
                <X className="h-4 w-4" strokeWidth={1.5} aria-hidden />
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
