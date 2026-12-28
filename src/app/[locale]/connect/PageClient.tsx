'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { Check, Loader2, Monitor, ShieldAlert, X } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { Link, useRouter } from '@/i18n/navigation'
import { useAuth } from '@/contexts/AuthContext'
import { pendingVerificationHref } from '@/lib/post-login'
import { GUEST_KEY } from '@/lib/start-progress'

interface Pending {
  userCode: string
  deviceName: string
  os: 'mac' | 'windows' | 'linux'
  email: string
}
type View = 'loading' | 'enter' | 'confirm' | 'done' | 'denied' | 'no_access' | 'failed'

const OS_NAMES = { mac: 'macOS', windows: 'Windows', linux: 'Linux' }

/**
 * Zweite Hälfte des Browser-Logins: Der Nutzer vergleicht den Code aus der App
 * und bestätigt. Bestätigt wird immer mit einem eigenen Klick – ein Link allein
 * darf nie ein fremdes Gerät verbinden.
 */
export default function ConnectPage() {
  const t = useTranslations('Connect')
  const params = useSearchParams()
  const router = useRouter()
  const { user, isAuthenticated, loading } = useAuth()
  const [view, setView] = useState<View>('loading')
  const [code, setCode] = useState(params.get('code') || '')
  const [pending, setPending] = useState<Pending | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState<'approve' | 'deny' | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)

  const toLogin = useCallback(() => {
    const next = `/connect${code ? `?code=${encodeURIComponent(code)}` : ''}`
    // Frisch eingerichtet und noch ohne Konto: gleich zur Registrierung.
    // Ältere App-Versionen schicken kein new=1, dann zählt der Startweg als Gast.
    let fresh = params.get('new') === '1'
    try {
      fresh ||= !!window.localStorage.getItem(GUEST_KEY)
    } catch {}
    router.replace(`/${fresh && !isAuthenticated ? 'register' : 'login'}?next=${encodeURIComponent(next)}`)
  }, [code, router, params, isAuthenticated])

  const fail = useCallback(
    (reason: string) => {
      if (reason === 'unauthorized') return toLogin()
      if (reason === 'email_not_verified') return router.replace(pendingVerificationHref(`/connect?code=${encodeURIComponent(code)}`))
      if (reason === 'no_access') return setView('no_access')
      if (reason === 'not_found' || reason === 'rate_limited') {
        setError(t(reason === 'not_found' ? 'notFound' : 'rateLimited'))
        return setView('enter')
      }
      setView('failed')
    },
    [router, t, toLogin, code]
  )

  const look = useCallback(
    async (value: string) => {
      setError('')
      setView('loading')
      try {
        const res = await fetch(`/api/desktop/login/confirm?code=${encodeURIComponent(value)}`, { credentials: 'include' })
        const data = await res.json()
        if (!res.ok) return fail(data.error)
        setPending(data)
        setView('confirm')
      } catch {
        setView('failed')
      }
    },
    [fail]
  )

  const started = useRef(false)
  useEffect(() => {
    if (loading || started.current) return
    started.current = true
    if (!isAuthenticated) toLogin()
    else if (code) look(code)
    else setView('enter')
  }, [loading, isAuthenticated, code, look, toLogin])

  useEffect(() => {
    if (view !== 'loading') heading.current?.focus({ preventScroll: true })
  }, [view])

  // Wer gerade im Startweg steckt, kommt von hier auf dessen letzte Seite.
  // Kurz warten: Die App holt ihren Schlüssel erst nach der Bestätigung ab.
  const userId = user?.id
  useEffect(() => {
    if (view !== 'done' || !userId) return
    const key = `ft_start_${userId}`
    try {
      const saved = JSON.parse(window.localStorage.getItem(key) || window.localStorage.getItem(GUEST_KEY) || '{}')
      if (saved.step !== 'install' && saved.step !== 'login') return
      window.localStorage.setItem(key, JSON.stringify({ ...saved, step: 'login' }))
      window.localStorage.removeItem(GUEST_KEY)
    } catch {
      return
    }
    const id = setTimeout(() => router.replace('/start'), 4000)
    return () => clearTimeout(id)
  }, [view, userId, router])

  const decide = async (approve: boolean) => {
    if (!pending) return
    setBusy(approve ? 'approve' : 'deny')
    try {
      const res = await fetch('/api/desktop/login/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ code: pending.userCode, approve }),
      })
      if (!res.ok) return fail((await res.json()).error)
      setView(approve ? 'done' : 'denied')
    } catch {
      setView('failed')
    } finally {
      setBusy(null)
    }
  }

  const h1 = (text: string) => (
    <h1 ref={heading} tabIndex={-1} className="ft-display-l m-0 text-center outline-none">
      {text}
    </h1>
  )
  const lead = (text: string) => <p className="ft-lead mt-4 mb-0 text-center break-words">{text}</p>
  const badge = (tone: string, icon: React.ReactNode) => (
    <div className={`mx-auto mb-7 w-20 h-20 rounded-pill flex items-center justify-center ${tone}`}>{icon}</div>
  )

  if (view === 'loading') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-bg">
        <span className="w-8 h-8 rounded-pill border-2 border-line border-t-ink animate-spin" role="status" aria-label={t('loading')} />
      </div>
    )
  }

  return (
    <div className="min-h-screen flex flex-col bg-bg text-ink">
      <header className="ft-container py-4">
        <Link href="/" className="inline-flex items-center gap-2.5 text-ink no-underline font-semibold">
          {/* eslint-disable-next-line @next/next/no-img-element -- SVG-Logo */}
          <img src="/brand/frametrain-icon-indigo.svg" alt="" width={32} height={32} />
          FrameTrain
        </Link>
      </header>

      <main className="flex-1 ft-container pt-6 pb-14 sm:pt-14">
        <div className="max-w-[520px] mx-auto">
          {view === 'confirm' && pending && (
            <>
              {h1(t('title'))}
              {lead(t('text', { email: pending.email }))}
              <div className="mt-8 rounded-lg border border-line bg-surface p-6 text-center">
                <p className="m-0 text-[14px] text-ink-muted">{t('code')}</p>
                <p className="m-0 mt-2 font-mono text-[30px] sm:text-[38px] leading-tight font-semibold tracking-[0.06em] text-ink">
                  {pending.userCode}
                </p>
                <p className="m-0 mt-5 pt-5 border-t border-line flex items-center justify-center gap-2 text-[15px] text-ink-muted min-w-0">
                  <Monitor className="w-4 h-4 flex-none" strokeWidth={1.5} aria-hidden="true" />
                  <span className="sr-only">{t('device')}: </span>
                  <span className="break-words min-w-0">{pending.deviceName} · {OS_NAMES[pending.os]}</span>
                </p>
              </div>
              <p className="mt-5 mb-0 flex gap-3 text-[15px] leading-6 text-ink-muted">
                <ShieldAlert className="w-5 h-5 mt-0.5 flex-none" strokeWidth={1.5} aria-hidden="true" />
                {t('warning')}
              </p>
              <div className="mt-8 flex flex-col gap-3">
                <button type="button" onClick={() => decide(true)} disabled={!!busy} className="ft-btn ft-btn--accent w-full">
                  {busy === 'approve' && <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />}
                  {t('approve')}
                </button>
                <button type="button" onClick={() => decide(false)} disabled={!!busy} className="ft-btn ft-btn--ghost w-full">
                  {t('deny')}
                </button>
              </div>
              <button type="button" onClick={toLogin} className="ft-link mt-4 mx-auto block min-h-[44px] text-[14px]">
                {t('other')}
              </button>
            </>
          )}

          {view === 'enter' && (
            <>
              {h1(t('enterTitle'))}
              {lead(t('enterText'))}
              <form
                className="mt-8"
                onSubmit={(e) => {
                  e.preventDefault()
                  look(code)
                }}
              >
                {error && <p id="code-error" role="alert" className="m-0 mb-4 text-[15px] leading-6 text-danger">{error}</p>}
                <label htmlFor="code" className="block text-[15px] font-semibold text-ink">{t('enterLabel')}</label>
                <input
                  id="code"
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  placeholder="BCDF-GHJK"
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  maxLength={12}
                  required
                  aria-describedby={error ? 'code-error' : undefined}
                  className="ft-input mt-2 text-center font-mono text-[22px] tracking-[0.06em]"
                />
                <button type="submit" className="ft-btn ft-btn--accent w-full mt-5">{t('enterButton')}</button>
              </form>
            </>
          )}

          {view === 'done' && (
            <div role="status">
              {badge('bg-indigo-button text-on-indigo', <Check className="w-10 h-10" strokeWidth={2.5} aria-hidden="true" />)}
              {h1(t('doneTitle'))}
              {lead(t('doneText'))}
            </div>
          )}
          {view === 'denied' && (
            <div role="status">
              {badge('border border-line text-ink', <X className="w-10 h-10" strokeWidth={2} aria-hidden="true" />)}
              {h1(t('deniedTitle'))}
              {lead(t('deniedText'))}
              <Link href="/dashboard" className="ft-btn ft-btn--ghost w-full mt-8">{t('dashboard')}</Link>
            </div>
          )}
          {view === 'no_access' && (
            <>
              {h1(t('noAccessTitle'))}
              {lead(t('noAccessText'))}
              <Link href="/payment" className="ft-btn ft-btn--accent w-full mt-8">{t('noAccessButton')}</Link>
            </>
          )}
          {view === 'failed' && (
            <>
              {h1(t('error'))}
              <button type="button" onClick={() => (code ? look(code) : setView('enter'))} className="ft-btn ft-btn--accent w-full mt-8">
                {t('retry')}
              </button>
            </>
          )}
          {user && view === 'done' && (
            <Link href="/dashboard" className="ft-link mt-8 flex justify-center items-center min-h-[44px] text-[14px]">{t('dashboard')}</Link>
          )}
        </div>
      </main>
    </div>
  )
}
