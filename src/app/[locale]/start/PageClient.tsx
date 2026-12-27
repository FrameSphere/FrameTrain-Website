'use client'

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowRight, Check, ChevronDown, Copy, Download, Loader2, Mail } from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'
import { Link, useRouter } from '@/i18n/navigation'
import { useAuth } from '@/contexts/AuthContext'
import { ZoneTrack } from '@/components/ZoneTrack'
import { readStoredPromoCode } from '@/components/PromoCapture'
import { DOWNLOAD_FLAG } from '@/components/GettingStartedChecklist'
import { OpenAppLink } from '@/components/OpenAppLink'
import { APP_SIGNED, canOpenApp, hasBrowserLogin, macOpensAnyway, opensByLink } from '@/lib/app-signing'
import { trackEvent } from '@/lib/events'
import { RELEASES_PAGE_URL } from '@/lib/github-releases'
import { detectPlatform, type DesktopOS } from '@/lib/platform'
import { useOAuthSignupTracking } from '@/lib/use-oauth-signup-tracking'
import { VIDEOS, youtubeWatchUrl } from '@/lib/videos'

type Step = 'load' | 'install' | 'login' | 'done'
type LinuxFormat = 'deb' | 'appimage'

const STEPS: Step[] = ['load', 'install', 'login', 'done']
/** Bereich (0 Browser, 1 Computer, 2 App) und Position des Punkts auf der Bahn. */
const PLACE: Record<Step, { zone: number; progress: number }> = {
  load: { zone: 0, progress: 0.17 },
  install: { zone: 1, progress: 0.5 },
  login: { zone: 2, progress: 0.83 },
  done: { zone: 2, progress: 1 },
}
const OS_LIST: DesktopOS[] = ['mac', 'windows', 'linux']
const POLL_MS = 5000

const COMMANDS = {
  mac: 'sudo xattr -cr "/Applications/FrameTrain.app"',
  deb: 'sudo apt install ~/Downloads/FrameTrain_*_amd64.deb',
  appimage: 'chmod +x ~/Downloads/FrameTrain_*.AppImage && ~/Downloads/FrameTrain_*.AppImage',
}

interface Account {
  apiKeys: { key: string; isActive: boolean; lastUsedAt: string | null }[]
  devices: { os: string | null; appVersion: string | null; lastUsedAt: string | null }[]
  lastDownload: { version: string } | null
  /** Verbundener KI-Assistent ("Claude", "ChatGPT") oder null */
  assistant: string | null
  remoteUsed: boolean
  isTrial: boolean
  promoAccessUntil: string | null
  isOAuthUser: boolean
  hasDesktopPassword: boolean
}

function CopyRow({ value, shown, label, copied, prose }: { value: string; shown?: string; label: string; copied: string; prose?: boolean }) {
  const [ok, setOk] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value)
      setOk(true)
      setTimeout(() => setOk(false), 2000)
    } catch {
      // Zwischenablage gesperrt → der Text ist markierbar
    }
  }
  return (
    <div className={`mt-2 flex gap-2 ${prose ? 'flex-col items-start' : 'items-center'} rounded-sm border border-line bg-bg p-1.5 pl-3`}>
      {prose ? (
        <p className="m-0 pt-1.5 pr-1.5 min-w-0 break-words select-all text-[14px] leading-[22px] text-ink">{value}</p>
      ) : (
        <code className="flex-1 min-w-0 break-all select-all font-mono text-[13px] leading-5 text-ink">{shown ?? value}</code>
      )}
      <button type="button" onClick={copy} className="ft-btn ft-btn--ghost ft-btn--sm !h-11 flex-none">
        {ok ? <Check className="w-4 h-4" aria-hidden="true" /> : <Copy className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />}
        <span aria-live="polite">{ok ? copied : label}</span>
      </button>
    </div>
  )
}

function Steps({ children }: { children: ReactNode[] }) {
  return (
    <ol className="m-0 mt-7 p-0 list-none flex flex-col gap-6 text-left">
      {children.filter(Boolean).map((c, i) => (
        <li key={i} className="flex gap-4">
          <span className="flex-none w-8 h-8 rounded-pill bg-indigo-button text-on-indigo text-[15px] font-semibold flex items-center justify-center">
            {i + 1}
          </span>
          <div className="flex-1 min-w-0 pt-0.5">{c}</div>
        </li>
      ))}
    </ol>
  )
}

const titleCls = 'm-0 text-[17px] leading-7 font-semibold text-ink'
const textCls = 'm-0 mt-1 text-[15px] leading-6 text-ink-muted'

/**
 * Startweg nach der Registrierung: laden → installieren → in der App anmelden.
 *
 * Die Bahn oben sagt jederzeit, ob der nächste Handgriff im Browser, am
 * Computer oder in der App passiert. Sobald sich die App mit dem Konto
 * verbunden hat (lastUsedAt am API-Key), springt die Seite von selbst weiter.
 */
export default function StartPage() {
  const t = useTranslations('Start')
  const locale = useLocale()
  const router = useRouter()
  const { user, isAuthenticated, loading } = useAuth()

  const [step, setStep] = useState<Step | null>(null)
  const [os, setOs] = useState<DesktopOS>('mac')
  /** System dieses Computers; null am Handy */
  const [here, setHere] = useState<DesktopOS | null>(null)
  const [mobile, setMobile] = useState(false)
  const [intel, setIntel] = useState(false)
  const [linux, setLinux] = useState<LinuxFormat>('deb')
  const [account, setAccount] = useState<Account | null>(null)
  const [accountError, setAccountError] = useState(false)
  const [download, setDownload] = useState<'idle' | 'busy' | 'started'>('idle')
  const [error, setError] = useState('')
  const [mail, setMail] = useState<'idle' | 'sending' | 'sent' | 'rate_limited' | 'error'>('idle')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [savingPassword, setSavingPassword] = useState(false)
  const [passwordError, setPasswordError] = useState('')
  const [promo, setPromo] = useState('')
  const [latest, setLatest] = useState('')
  /** Vom Nutzer gewählter Anmeldeweg; null = nach geladener App-Version */
  const [loginWay, setLoginWay] = useState<'browser' | 'key' | null>(null)
  const scene = useRef<HTMLDivElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const moving = useRef(false)
  const startedAt = useRef(0)

  const ready = !loading && isAuthenticated && !!user && user.emailVerified !== false && user.hasPaid === true
  useOAuthSignupTracking(ready)

  // Zugang prüfen
  useEffect(() => {
    if (loading) return
    if (!isAuthenticated) router.replace('/login?next=/start')
    else if (user?.emailVerified === false) router.replace('/verify-email/pending')
    else if (user && !user.hasPaid) router.replace('/payment')
  }, [loading, isAuthenticated, user, router])

  // Gerät erkennen und gemerkten Stand laden
  const userId = user?.id
  useEffect(() => {
    if (!ready || !userId) return
    const info = detectPlatform()
    if (info.os) setOs(info.os)
    setHere(info.mobile ? null : info.os)
    setMobile(info.mobile)
    setIntel(info.os === 'mac' && info.macChip === 'intel')
    setPromo(readStoredPromoCode())
    let saved: { step?: Step; at?: number } = {}
    try {
      saved = JSON.parse(window.localStorage.getItem(`ft_start_${userId}`) || '{}')
    } catch {}
    startedAt.current = saved.at || Date.now()
    setStep(!info.mobile && saved.step && STEPS.includes(saved.step) ? saved.step : 'load')
  }, [ready, userId])

  useEffect(() => {
    if (!step || !userId) return
    try {
      window.localStorage.setItem(`ft_start_${userId}`, JSON.stringify({ step, at: startedAt.current }))
    } catch {}
  }, [step, userId])

  // Szene klappt in den Punkt ein, die nächste klappt daraus auf
  const go = useCallback(async (to: Step) => {
    if (moving.current) return
    moving.current = true
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!calm && scene.current) {
      const out = scene.current.animate(
        [{ transform: 'none', opacity: 1 }, { transform: 'translateY(-40px) scale(0.9)', opacity: 0 }],
        { duration: 220, easing: 'cubic-bezier(0.6, 0, 0.9, 0.4)', fill: 'forwards' }
      )
      // Hintergrund-Tabs halten Animationen an – dann nicht ewig warten
      await Promise.race([out.finished.catch(() => {}), new Promise((r) => setTimeout(r, 400))])
      out.cancel()
    }
    setStep(to)
    window.scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' })
    moving.current = false
  }, [])

  const firstScene = useRef(true)
  useEffect(() => {
    if (!step || !scene.current) return
    if (!firstScene.current) heading.current?.focus({ preventScroll: true })
    firstScene.current = false
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    Array.from(scene.current.children).forEach((el, i) =>
      el.animate([{ opacity: 0, transform: 'translateY(-24px) scale(0.96)' }, { opacity: 1, transform: 'none' }], {
        duration: 460,
        delay: 120 + i * 60,
        easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
        fill: 'backwards',
      })
    )
  }, [step])

  const loadAccount = useCallback(async (): Promise<Account | null> => {
    try {
      const res = await fetch('/api/keys', { credentials: 'include' })
      if (!res.ok) throw new Error()
      const data: Account = await res.json()
      setAccount(data)
      setAccountError(false)
      return data
    } catch {
      setAccountError(true)
      return null
    }
  }, [])

  useEffect(() => {
    if (!ready) return
    loadAccount()
    fetch('/api/app-version')
      .then((r) => r.json())
      .then((d) => setLatest(d.success ? d.version : ''))
      .catch(() => {})
  }, [ready, loadAccount])

  // Warten, bis sich die App meldet
  useEffect(() => {
    if (step !== 'login') return
    let stop = false
    const check = async () => {
      if (document.hidden) return
      const data = await loadAccount()
      const used = [...(data?.apiKeys ?? []), ...(data?.devices ?? [])].some((k) => k.lastUsedAt && +new Date(k.lastUsedAt) >= startedAt.current)
      if (used && !stop) go('done')
    }
    check()
    const id = setInterval(check, POLL_MS)
    document.addEventListener('visibilitychange', check)
    return () => {
      stop = true
      clearInterval(id)
      document.removeEventListener('visibilitychange', check)
    }
  }, [step, loadAccount, go])

  const startDownload = async () => {
    setDownload('busy')
    setError('')
    try {
      const format = os === 'linux' ? `&format=${linux}` : ''
      const res = await fetch(`/api/download-app?platform=${os}${format}&source=start`, { credentials: 'include' })
      const data = await res.json()
      if (!res.ok) throw new Error()
      trackEvent('download_start', { platform: os, via: 'start' })
      try {
        window.localStorage.setItem(DOWNLOAD_FLAG, '1')
      } catch {}
      window.location.href = data.download_url
      setDownload('started')
      loadAccount()
      setTimeout(() => go('install'), 1400)
    } catch {
      setDownload('idle')
      setError(t('load.error'))
    }
  }

  const sendLink = async () => {
    setMail('sending')
    try {
      const res = await fetch('/api/download-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ locale }),
      })
      setMail(res.ok ? 'sent' : res.status === 429 ? 'rate_limited' : 'error')
      if (res.ok) trackEvent('download_start', { platform: 'mobile', via: 'email_link' })
    } catch {
      setMail('error')
    }
  }

  const savePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    setSavingPassword(true)
    setPasswordError('')
    try {
      const res = await fetch('/api/desktop-password/set', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ password }),
      })
      if (!res.ok) throw new Error()
      setPassword('')
      await loadAccount()
    } catch {
      setPasswordError(t('login.passwordError'))
    } finally {
      setSavingPassword(false)
    }
  }

  if (!ready || !step) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-bg">
        <span className="w-8 h-8 rounded-pill border-2 border-line border-t-ink animate-spin" role="status" aria-label={t('loading')} />
      </div>
    )
  }

  const key = account?.apiKeys.find((k) => k.isActive)?.key
  const browserLogin = loginWay ? loginWay === 'browser' : hasBrowserLogin(account?.lastDownload?.version || latest)
  // Nur anbieten, wenn die App für diesen Computer gedacht ist und den Link kennt
  const byLink = here === os && opensByLink(account?.lastDownload?.version || latest)
  // Das AppImage meldet den Link erst beim ersten Start an; der Befehl startet es schon
  // Welcher Freigabe-Schritt passt: Terminal-Befehl oder „Dennoch öffnen“
  const unsigned = os === 'mac' && macOpensAnyway(account?.lastDownload?.version || latest) ? 'macSettings' : os
  const openToInstall = byLink && !(os === 'linux' && linux === 'appimage')
  const needsPassword = !!account?.isOAuthUser && !account.hasDesktopPassword
  // Aus Claude oder ChatGPT gekommen: Ohne Fernzugriff erreicht der Chat die App nicht
  const needsRemote = !!account?.assistant && !account.remoteUsed
  const until =
    account?.isTrial && account.promoAccessUntil
      ? new Date(account.promoAccessUntil).toLocaleDateString(locale === 'en' ? 'en-GB' : 'de-DE', { day: 'numeric', month: 'long' })
      : null
  const names = t.raw('os') as Record<DesktopOS, string>
  const onPhone = mobile && step === 'load'
  const place = PLACE[step]

  const h1 = (text: string) => (
    <h1 ref={heading} tabIndex={-1} className="ft-display-l m-0 text-center outline-none">
      {text}
    </h1>
  )

  const osPicker = (
    <div className="mt-8">
      <p id="os-label" className="m-0 text-center text-[14px] text-ink-faint">{t('load.other')}</p>
      <div role="group" aria-labelledby="os-label" className="mt-2 flex justify-center gap-2">
        {OS_LIST.map((o) => (
          <button
            key={o}
            type="button"
            aria-pressed={os === o}
            onClick={() => setOs(o)}
            className={`h-11 px-4 rounded-pill border text-[15px] transition-colors duration-150 ${
              os === o ? 'border-line-strong bg-surface-raised text-ink' : 'border-line text-ink-muted hover:text-ink'
            }`}
          >
            {names[o]}
          </button>
        ))}
      </div>
    </div>
  )

  return (
    <div className="min-h-screen flex flex-col bg-bg text-ink">
      <header className="ft-container py-4 flex items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-2.5 text-ink no-underline font-semibold">
          {/* eslint-disable-next-line @next/next/no-img-element -- SVG-Logo */}
          <img src="/brand/frametrain-icon-indigo.svg" alt="" width={32} height={32} />
          FrameTrain
        </Link>
        <Link href="/dashboard" className="inline-flex items-center min-h-[44px] text-[14px] text-ink-muted hover:text-ink">
          {t('later')}
        </Link>
      </header>

      <main className="flex-1 ft-container pb-14">
        <div className="max-w-[600px] mx-auto">
          <ZoneTrack zones={t.raw('zones') as string[]} current={place.zone} progress={place.progress} />

          <div ref={scene} key={onPhone ? 'phone' : step} className="mt-10 sm:mt-14">
            {/* ── Handy: Übergabe an den Computer ── */}
            {onPhone && (
              <>
                {h1(t('phone.title'))}
                <p className="ft-lead mt-4 mb-0 text-center">{t('phone.text')}</p>
                <div className="mt-8">
                  <button
                    type="button"
                    onClick={sendLink}
                    disabled={mail === 'sending' || mail === 'sent'}
                    className="ft-btn ft-btn--accent w-full"
                  >
                    {mail === 'sending' ? (
                      <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                    ) : mail === 'sent' ? (
                      <Check className="w-5 h-5" aria-hidden="true" />
                    ) : (
                      <Mail className="w-5 h-5" strokeWidth={1.5} aria-hidden="true" />
                    )}
                    {mail === 'sent' ? t('phone.sentButton') : t('phone.send')}
                  </button>
                  <p role="status" className="mt-4 mb-0 text-center text-[15px] leading-6 text-ink-muted break-words">
                    {mail === 'sent'
                      ? t('phone.sent', { email: user.email })
                      : mail === 'rate_limited'
                        ? t('phone.rateLimited')
                        : mail === 'error'
                          ? t('phone.error')
                          : t('phone.to', { email: user.email })}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setMobile(false)}
                  className="mt-6 mx-auto block min-h-[44px] text-[14px] text-ink-faint underline underline-offset-4"
                >
                  {t('phone.anyway')}
                </button>
              </>
            )}

            {/* ── 1. Laden (Browser) ── */}
            {step === 'load' && !onPhone && (
              <>
                {h1(t('load.title', { os: names[os] }))}
                <p className="ft-lead mt-4 mb-0 text-center">{account?.assistant
                    ? t('load.assistant', { name: account.assistant })
                    : until
                      ? t('load.trial', { date: until })
                      : t('load.text')}</p>
                {os === 'mac' && (
                  <p
                    role={intel ? 'alert' : undefined}
                    className={`mt-5 mb-0 rounded-md border p-4 text-center text-[15px] leading-6 ${
                      intel ? 'border-danger text-ink' : 'border-line text-ink-muted'
                    }`}
                  >
                    {intel ? t('load.intel') : t('load.apple')}
                  </p>
                )}
                {os === 'linux' && (
                  <div role="group" aria-label={t('load.linuxLabel')} className="mt-5 grid grid-cols-2 gap-2">
                    {(['deb', 'appimage'] as LinuxFormat[]).map((f) => (
                      <button
                        key={f}
                        type="button"
                        aria-pressed={linux === f}
                        onClick={() => setLinux(f)}
                        className={`min-h-[56px] px-3 rounded-md border text-[15px] leading-5 ${
                          linux === f ? 'border-line-strong bg-surface-raised text-ink' : 'border-line text-ink-muted'
                        }`}
                      >
                        {t(`load.${f}`)}
                      </button>
                    ))}
                  </div>
                )}
                <div className="mt-7">
                  <button type="button" onClick={startDownload} disabled={download !== 'idle'} className="ft-btn ft-btn--accent w-full">
                    {download === 'busy' ? (
                      <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                    ) : download === 'started' ? (
                      <Check className="w-5 h-5" aria-hidden="true" />
                    ) : (
                      <Download className="w-5 h-5" strokeWidth={1.5} aria-hidden="true" />
                    )}
                    <span aria-live="polite">{download === 'started' ? t('load.started') : t('load.button')}</span>
                  </button>
                  {error && (
                    <p role="alert" className="mt-3 mb-0 text-center text-[15px] text-danger">
                      {error}
                    </p>
                  )}
                </div>
                {osPicker}
              </>
            )}

            {/* ── 2. Installieren (Computer) ── */}
            {step === 'install' && (
              <>
                {h1(t('install.title'))}
                <p className="ft-lead mt-4 mb-0 text-center">{t('install.text')}</p>
                <Steps>
                  <>
                    <p className={titleCls}>{t('install.python.title')}</p>
                    <p className={textCls}>{t('install.python.text')}</p>
                    <a
                      href="https://www.python.org/downloads/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ft-link inline-flex items-center min-h-[44px] text-[15px] font-medium"
                    >
                      {t('install.python.cta')}
                    </a>
                  </>
                  <>
                    <p className={titleCls}>{t(`install.${os === 'linux' ? linux : os}.title`)}</p>
                    <p className={textCls}>{t(`install.${os === 'linux' ? linux : os}.text`)}</p>
                    {os === 'linux' && <CopyRow value={COMMANDS[linux]} label={t('copy')} copied={t('copied')} />}
                  </>
                  {/* Entfällt, sobald die App signiert ist (lib/app-signing.ts) */}
                  {os !== 'linux' && !APP_SIGNED[os] && (
                    <>
                      <p className={titleCls}>{t(`install.unsigned.${unsigned}.title`)}</p>
                      <p className={textCls}>{t(`install.unsigned.${unsigned}.text`)}</p>
                      {unsigned === 'mac' && <CopyRow value={COMMANDS.mac} label={t('copy')} copied={t('copied')} />}
                      <p className="m-0 mt-2 text-[14px] leading-[22px] text-ink-faint">{t(`install.unsigned.${unsigned}.why`)}</p>
                    </>
                  )}
                  <>
                    <p className={titleCls}>{t('install.open.title')}</p>
                    <p className={textCls}>{t(openToInstall ? 'install.open.link' : `install.open.${os}`)}</p>
                  </>
                </Steps>
                {/* Nur für den Notfall, deshalb zugeklappt */}
                <details className="group mt-7 rounded-md border border-line px-4 text-left">
                  <summary className="min-h-[48px] flex items-center justify-between list-none [&::-webkit-details-marker]:hidden cursor-pointer text-[15px] font-medium text-ink">
                    {t('install.stuck.title')}
                    <ChevronDown className="w-5 h-5 flex-none text-ink-muted group-open:rotate-180" strokeWidth={1.5} aria-hidden="true" />
                  </summary>
                  <div className="pb-4">
                    <p className="m-0 text-[15px] leading-6 text-ink-muted">{t('install.stuck.text')}</p>
                    <CopyRow value={t('install.stuck.prompt', { url: RELEASES_PAGE_URL })} prose label={t('copy')} copied={t('copied')} />
                  </div>
                </details>
                {openToInstall ? (
                  <OpenAppLink to="login" onOpen={() => go('login')} className="ft-btn ft-btn--accent w-full mt-9">
                    {t('openApp')}
                  </OpenAppLink>
                ) : (
                  <button type="button" onClick={() => go('login')} className="ft-btn ft-btn--accent w-full mt-9">
                    {t('install.next')}
                  </button>
                )}
                <div className="mt-5 flex flex-wrap justify-center gap-x-6 text-[14px]">
                  {openToInstall && (
                    <button type="button" onClick={() => go('login')} className="ft-link min-h-[44px]">
                      {t('install.next')}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setDownload('idle')
                      go('load')
                    }}
                    className="ft-link min-h-[44px]"
                  >
                    {t('install.again')}
                  </button>
                  <a
                    href={youtubeWatchUrl(VIDEOS.install)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ft-link inline-flex items-center min-h-[44px]"
                  >
                    {t('install.video')}
                  </a>
                </div>
              </>
            )}

            {/* ── 3. In der App anmelden ── */}
            {step === 'login' && (
              <>
                <p className="m-0 mb-5 text-center">
                  <span className="inline-block rounded-pill px-4 py-1.5 bg-output text-on-output text-[14px] leading-5 font-semibold">
                    {t('login.badge')}
                  </span>
                </p>
                {h1(t('login.title'))}
                <p className="ft-lead mt-4 mb-0 text-center">{t(browserLogin ? 'login.browser.text' : 'login.text')}</p>

                {/* Fensterrahmen: Das hier tippst du in der App ein */}
                <section className="mt-8 rounded-lg border border-line bg-surface overflow-hidden" aria-label={t('login.window')}>
                  <div className="flex items-center gap-1.5 px-4 h-11 border-b border-line" aria-hidden="true">
                    {[0, 1, 2].map((i) => (
                      <span key={i} className="w-2.5 h-2.5 rounded-pill bg-line-strong" />
                    ))}
                    <span className="flex-1 pr-10 text-center text-[13px] text-ink-muted">{t('login.window')}</span>
                  </div>
                  {browserLogin ? (
                    <div className="px-5 pb-6 sm:px-6">
                      <Steps>
                        <>
                          <p className={titleCls}>{t('login.browser.click')}</p>
                          <p className={textCls}>{t(byLink ? 'login.browser.clickTextLink' : 'login.browser.clickText')}</p>
                        </>
                        <>
                          <p className={titleCls}>{t('login.browser.confirm')}</p>
                          <p className={textCls}>{t('login.browser.confirmText')}</p>
                        </>
                      </Steps>
                    </div>
                  ) : (
                  <div className="p-5 sm:p-6 flex flex-col gap-6">
                    <div>
                      <p className={titleCls}>{t('login.key')}</p>
                      {key ? (
                        <CopyRow value={key} shown={`${key.slice(0, 7)}…${key.slice(-4)}`} label={t('copy')} copied={t('copied')} />
                      ) : (
                        <p className={textCls}>
                          {accountError ? t('login.keyError') : account ? t('login.keyMissing') : t('loading')}
                        </p>
                      )}
                    </div>
                    <div>
                      <p className={titleCls}>{t('login.password')}</p>
                      {!account ? null : needsPassword ? (
                        <form onSubmit={savePassword}>
                          <label htmlFor="app-password" className={`${textCls} block`}>
                            {t('login.passwordNew')}
                          </label>
                          <input
                            id="app-password"
                            type={showPassword ? 'text' : 'password'}
                            required
                            minLength={8}
                            maxLength={128}
                            autoComplete="new-password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            className="ft-input mt-3"
                          />
                          <label className="mt-1 flex items-center gap-2.5 min-h-[44px] text-[14px] text-ink-muted cursor-pointer">
                            <input
                              type="checkbox"
                              checked={showPassword}
                              onChange={(e) => setShowPassword(e.target.checked)}
                              className="w-5 h-5 accent-[var(--indigo-button)]"
                            />
                            {t('login.passwordShow')}
                          </label>
                          {passwordError && <p role="alert" className="m-0 mb-3 text-[14px] text-danger">{passwordError}</p>}
                          <button type="submit" disabled={savingPassword || password.length < 8} className="ft-btn ft-btn--primary w-full mt-1">
                            {t('login.passwordSave')}
                          </button>
                        </form>
                      ) : (
                        <p className={textCls}>{account.hasDesktopPassword ? t('login.passwordDesktop') : t('login.passwordAccount')}</p>
                      )}
                    </div>
                  </div>
                  )}
                </section>

                {byLink && (
                  <div className="mt-6">
                    <OpenAppLink to={browserLogin ? 'login' : 'open'} className="ft-btn ft-btn--primary w-full">
                      {t('openApp')}
                    </OpenAppLink>
                    <p className="mt-3 mb-0 text-center text-[14px] leading-[22px] text-ink-muted">
                      {t('openHelp')} {t(`install.open.${os}`)}
                    </p>
                  </div>
                )}

                <p role="status" className="mt-7 mb-0 flex items-center justify-center gap-3 text-[15px] leading-6 text-ink-muted">
                  <Loader2 className="w-4 h-4 flex-none animate-spin motion-reduce:animate-none" aria-hidden="true" />
                  {t('login.waiting')}
                </p>
                <div className="mt-5 flex flex-wrap justify-center gap-x-6 text-[14px]">
                  <button type="button" onClick={() => setLoginWay(browserLogin ? 'key' : 'browser')} className="ft-link min-h-[44px]">
                    {t(browserLogin ? 'login.toKey' : 'login.toBrowser')}
                  </button>
                  <button type="button" onClick={() => go('install')} className="ft-link min-h-[44px]">
                    {t('login.back')}
                  </button>
                </div>
              </>
            )}

            {/* ── 4. Verbunden ── */}
            {step === 'done' && (
              <>
                <div className="mx-auto mb-7 w-24 h-24 rounded-pill bg-indigo-button text-on-indigo flex items-center justify-center">
                  <Check className="w-12 h-12" strokeWidth={2.5} aria-hidden="true" />
                </div>
                {h1(t('done.title'))}
                <p className="ft-lead mt-4 mb-0 text-center">{needsRemote ? t('done.assistant', { name: account.assistant! }) : t('done.text')}</p>
                <div className="mt-8 flex flex-col gap-3">
                  {canOpenApp(account?.devices ?? [], here) && (
                    <OpenAppLink className="ft-btn ft-btn--accent w-full">{t('openApp')}</OpenAppLink>
                  )}
                  <a
                    href={youtubeWatchUrl(VIDEOS.train)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`ft-btn w-full ${canOpenApp(account?.devices ?? [], here) ? 'ft-btn--ghost' : 'ft-btn--accent'}`}
                  >
                    {t('done.video')}
                  </a>
                  {!until && (
                    <Link href="/dashboard" className="ft-btn ft-btn--ghost w-full">
                      {t('done.dashboard')}
                      <ArrowRight className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
                    </Link>
                  )}
                </div>
                {/* Nur in der Testphase: Der Checkout übernimmt die restlichen Tage */}
                {until && (
                  <section aria-labelledby="plan-title" className="mt-10 rounded-lg border border-line bg-surface p-5 sm:p-6 text-center">
                    <h2 id="plan-title" className="m-0 text-[19px] leading-7 font-semibold text-ink">{t('done.plan.title')}</h2>
                    <p className="m-0 mt-2 text-[15px] leading-6 text-ink-muted">{t('done.plan.text', { date: until })}</p>
                    <div className="mt-5 grid sm:grid-cols-2 gap-3">
                      <Link href="/payment?plan=monthly" className="ft-btn ft-btn--primary w-full">{t('done.plan.subscribe')}</Link>
                      <Link href="/dashboard" className="ft-btn ft-btn--ghost w-full">{t('done.plan.later')}</Link>
                    </div>
                    <p className="m-0 mt-4 text-[14px] leading-[22px] text-ink-faint">{t('done.plan.note')}</p>
                  </section>
                )}
              </>
            )}
          </div>

          {promo && (step === 'load' || step === 'done') && (
            <p className="mt-8 mb-0 text-center text-[14px]">
              <Link href="/redeem" className="ft-link inline-flex items-center min-h-[44px]">
                {t('promo', { code: promo })}
              </Link>
            </p>
          )}
        </div>
      </main>

      <footer className="ft-container py-5 flex flex-wrap justify-center gap-x-6 text-[13px]">
        {(['support', 'imprint', 'privacy'] as const).map((p) => (
          <Link key={p} href={`/${p}`} className="inline-flex items-center min-h-[44px] text-ink-faint hover:text-ink">
            {t(`footer.${p}`)}
          </Link>
        ))}
      </footer>
    </div>
  )
}
