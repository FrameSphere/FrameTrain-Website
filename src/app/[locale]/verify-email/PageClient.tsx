'use client'

import { Suspense, useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { detectPlatform } from '@/lib/platform'
import { Link, useRouter } from '@/i18n/navigation'
import { isAppReturn, readOauthReturn } from '@/lib/post-login'
import { useAuth } from '@/contexts/AuthContext'
import { Header } from '@/components/Header'
import { Footer } from '@/components/Footer'
import { CheckCircle, XCircle, Loader2 } from 'lucide-react'
import { useTranslations, useLocale } from 'next-intl'

type Status = 'verifying' | 'success' | 'error'
// Wohin es nach der Bestätigung weitergeht. Der Mail-Link wird oft in einem
// Browser ohne Session geöffnet (z. B. auf dem Handy) – dann führt der Button
// zur Anmeldung statt in einen geschützten Bereich.
type Destination = 'payment' | 'start' | 'login'

const DESTINATION_HREF: Record<Destination, string> = {
  payment: '/payment',
  start: '/start',
  login: '/login?next=/start',
}

const DESTINATION_LABEL: Record<Destination, string> = {
  payment: 'continuePayment',
  start: 'continueButton',
  login: 'continueLogin',
}

function VerifyEmailContent() {
  const searchParams = useSearchParams()
  const { refreshUser, user } = useAuth()
  const router = useRouter()
  const t = useTranslations('Auth.verifyEmail.page')
  const [status, setStatus] = useState<Status>('verifying')
  const [message, setMessage] = useState('')
  const [destination, setDestination] = useState<Destination>('login')
  // Der Mail-Link wird oft am Handy geöffnet, FrameTrain läuft aber nur am
  // Rechner. Dann führt der nächste Schritt dorthin statt ins Dashboard.
  const [mobile, setMobile] = useState(false)
  const [mailState, setMailState] = useState<'idle' | 'sending' | 'sent' | 'rate_limited' | 'error'>('idle')
  const locale = useLocale()

  // Aus Claude/ChatGPT gekommen: hier weiter zur Freigabe statt ins Dashboard
  const [oauthReturn, setOauthReturn] = useState<string | null>(null)

  useEffect(() => {
    setOauthReturn(readOauthReturn())
    setMobile(detectPlatform().mobile)
  }, [])

  const sendDownloadLink = async () => {
    setMailState('sending')
    try {
      const res = await fetch('/api/download-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ locale }),
      })
      setMailState(res.ok ? 'sent' : res.status === 429 ? 'rate_limited' : 'error')
    } catch {
      setMailState('error')
    }
  }

  useEffect(() => {
    const token = searchParams.get('token')
    if (!token) {
      setStatus('error')
      setMessage(t('missingToken'))
      return
    }

    let cancelled = false
    ;(async () => {
      try {
        const res = await fetch('/api/auth/verify-email', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token }),
        })
        const data = await res.json()
        if (cancelled) return
        if (!res.ok) {
          setStatus('error')
          setMessage(data.error || t('genericError'))
          return
        }
        setStatus('success')
        setMessage(data.alreadyVerified ? t('alreadyVerified') : t('success'))
        refreshUser()

        // Ziel des Weiter-Buttons anhand der Session bestimmen. Eigenes
        // try/catch: die Bestätigung selbst war erfolgreich und darf durch
        // einen Fehler beim Nachschlagen nicht als Fehler dargestellt werden.
        try {
          const meRes = await fetch('/api/auth/me', { credentials: 'include' })
          if (cancelled) return
          if (meRes.ok) {
            const me = await meRes.json()
            if (!cancelled) {
              const to: Destination = me.user?.hasPaid ? 'start' : 'payment'
              setDestination(to)
              // Kein Zwischenklick nötig: kurz die Bestätigung zeigen, dann weiter.
              // Nicht am Handy (Link an den Rechner) und nicht auf dem Rückweg zur KI-Freigabe.
              if (to === 'start' && !readOauthReturn() && !detectPlatform().mobile) setTimeout(() => { if (!cancelled) router.replace('/start') }, 1200)
            }
          }
        } catch {
          // Session unbekannt → Button führt zur Anmeldung (Default)
        }
      } catch {
        if (!cancelled) {
          setStatus('error')
          setMessage(t('genericError'))
        }
      }
    })()

    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams])

  // Ohne Session fuehrt die Freigabe-Seite selbst zuerst zur Anmeldung.
  const toAssistant = oauthReturn

  return (
    <div className="bg-surface border border-line rounded-lg p-8 border border-line text-center">
      <div className="inline-flex items-center justify-center w-16 h-16 rounded-lg mb-4 bg-ghost-fill border border-line ">
        {status === 'verifying' && <Loader2 className="w-8 h-8 text-ink animate-spin" />}
        {status === 'success' && <CheckCircle className="w-8 h-8 text-ink" />}
        {status === 'error' && <XCircle className="w-8 h-8 text-ink" />}
      </div>
      <h1 className="text-2xl font-semibold text-ink mb-2">
        {status === 'verifying' ? t('verifyingTitle') : status === 'success' ? t('successTitle') : t('errorTitle')}
      </h1>
      <p className="text-ink-muted mb-6">{status === 'verifying' ? t('verifyingText') : message}</p>

      {status === 'success' && toAssistant && (
        <a
          href={toAssistant}
          className="inline-block w-full py-3 bg-indigo-button hover:bg-indigo-hover text-on-indigo shadow-button-edge rounded-md font-semibold transition duration-200 ease-out"
        >
          {t(isAppReturn(oauthReturn) ? 'continueApp' : 'continueAssistant')}
        </a>
      )}

      {status === 'success' && !toAssistant && mobile && destination !== 'login' && (
        <div className="mb-4 text-left px-4 py-4 rounded-md bg-ghost-fill border border-line">
          <p className="m-0 text-[14px] leading-[22px] text-ink-muted">{t('mobileNote')}</p>
          {mailState !== 'sent' && <button
            type="button"
            onClick={sendDownloadLink}
            disabled={mailState === 'sending'}
            className="mt-3 w-full py-3 bg-indigo-button hover:bg-indigo-hover text-on-indigo shadow-button-edge rounded-md font-semibold transition duration-200 ease-out disabled:opacity-60"
          >
            {mailState === 'sending' ? t('mobile_sending') : t('mobile_send')}
          </button>}
          {mailState === 'sent' && <p className="mt-2 mb-0 text-[13px] text-success">{t('mobile_sent', { email: user?.email ?? '' })}</p>}
          {mailState === 'rate_limited' && <p className="mt-2 mb-0 text-[13px] text-ink-muted">{t('mobile_rateLimited')}</p>}
          {mailState === 'error' && <p className="mt-2 mb-0 text-[13px] text-danger">{t('mobile_error')}</p>}
        </div>
      )}

      {status === 'success' && !toAssistant && mobile && destination === 'login' && (
        <p className="mb-4 px-4 py-3 rounded-md bg-indigo-soft border border-line text-[14px] text-indigo-text">
          {t('continueOnComputer')}
        </p>
      )}

      {status !== 'verifying' && !(status === 'success' && (mobile || toAssistant)) && (
        <Link
          href={DESTINATION_HREF[destination]}
          className="inline-block w-full py-3 bg-indigo-button hover:bg-indigo-hover text-on-indigo shadow-button-edge rounded-md font-semibold   transition duration-200 ease-out"
        >
          {t(DESTINATION_LABEL[destination] as any)}
        </Link>
      )}

      {status === 'success' && !toAssistant && mobile && (
        <Link href={DESTINATION_HREF[destination]} className="text-[14px] ft-link">
          {destination === 'login' ? t('continueLoginHere') : t(DESTINATION_LABEL[destination] as any)}
        </Link>
      )}
    </div>
  )
}

export default function VerifyEmailPage() {
  const t = useTranslations('Auth.verifyEmail.page')
  return (
    <div className="min-h-screen flex flex-col">
      <Header />

      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-md">
          <Suspense fallback={
            <div className="bg-surface border border-line rounded-lg p-8 border border-line flex items-center justify-center min-h-[300px]">
              <div className="text-ink-muted">{t('verifyingText')}</div>
            </div>
          }>
            <VerifyEmailContent />
          </Suspense>
        </div>
      </main>

      <Footer />
    </div>
  )
}
