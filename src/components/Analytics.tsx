'use client'

import { useEffect, useRef, useState } from 'react'
import Script from 'next/script'
import { usePathname } from 'next/navigation'
import {
  CLARITY_ID,
  CONSENT_EVENT,
  GA_ID,
  GOOGLE_ADS_ID,
  META_PIXEL_ID,
  readConsent,
  trackPageView,
} from '@/lib/analytics'

// ─── Tag-Loader ────────────────────────────────────────────────────────────────
//
// Lädt GA4 / Google Ads / Meta Pixel / Microsoft Clarity AUSSCHLIESSLICH dann, wenn
//   1. die jeweilige NEXT_PUBLIC-Env-Var gesetzt ist  UND
//   2. der Nutzer im Cookie-Banner zugestimmt hat.
// Ohne Zustimmung wird kein einziges Drittanbieter-Script angefordert.
// Der Consent-Mode-v2-Default ("denied") steht im <head> des Layouts.

function useConsentGranted(): boolean {
  const [granted, setGranted] = useState(false)

  useEffect(() => {
    setGranted(readConsent() === 'granted')
    const onChange = () => setGranted(readConsent() === 'granted')
    window.addEventListener(CONSENT_EVENT, onChange)
    // Zustimmung in einem anderen Tab
    window.addEventListener('storage', onChange)
    return () => {
      window.removeEventListener(CONSENT_EVENT, onChange)
      window.removeEventListener('storage', onChange)
    }
  }, [])

  return granted
}

/** SPA-Navigationen an GA4/Meta melden (gtag zählt sonst nur den ersten Load). */
function PageViewTracker({ enabled }: { enabled: boolean }) {
  // Bewusst ohne useSearchParams: das würde jede statische Seite, die dieses
  // Layout nutzt, in Client-Side-Rendering zwingen (Next.js verlangt dafür eine
  // Suspense-Boundary). Der initiale Page-View inkl. UTM-Parametern kommt
  // ohnehin aus gtag('config') bzw. dem Pixel-Init.
  const pathname = usePathname()
  const firstRun = useRef(true)

  useEffect(() => {
    if (!enabled) return
    // Der initiale Page-View kommt bereits aus gtag('config') bzw. dem Pixel-Init
    if (firstRun.current) {
      firstRun.current = false
      return
    }
    trackPageView(pathname)
  }, [enabled, pathname])

  return null
}

// ─── Microsoft Clarity ─────────────────────────────────────────────────────────
//
// Clarity zeichnet Sitzungen auf (Klicks, Scrollen, DOM) und speichert die
// volle URL. Auf diesen Seiten stehen Tokens in der URL oder persönliche Daten
// im DOM – dort wird Clarity weder geladen noch aufgezeichnet.
// Pfade kommen mit Locale-Präfix (localePrefix: 'always'), z.B. /de/dashboard.
const CLARITY_EXCLUDED = /^\/[a-z]{2}\/(dashboard|verify-email|payment|oauth|login|register|redeem|email|sso-welcome|cancel)(\/|$)/

function isClarityExcluded(pathname: string | null): boolean {
  return Boolean(pathname && CLARITY_EXCLUDED.test(pathname))
}

/**
 * Wurde Clarity auf einer erlaubten Seite geladen und der Nutzer navigiert
 * clientseitig auf eine ausgeschlossene Seite, pausiert die Aufzeichnung dort.
 */
function ClarityPathGuard({ loaded, granted }: { loaded: boolean; granted: boolean }) {
  const pathname = usePathname()

  useEffect(() => {
    if (!loaded) return
    const clarity = (window as any).clarity
    if (typeof clarity !== 'function') return
    // Nach einem Widerruf bleibt Clarity gestoppt, egal wohin navigiert wird.
    clarity(granted && !isClarityExcluded(pathname) ? 'start' : 'stop')
  }, [loaded, granted, pathname])

  return null
}

function useClarityLoaded(granted: boolean, pathname: string | null): boolean {
  // Einmal geladen bleibt das Script im Dokument; der Guard steuert dann nur
  // noch Start/Stop. Initial nur laden, wenn die aktuelle Seite erlaubt ist.
  const [loaded, setLoaded] = useState(false)
  useEffect(() => {
    if (granted && CLARITY_ID && !isClarityExcluded(pathname)) setLoaded(true)
  }, [granted, pathname])
  return loaded
}

export function Analytics() {
  const granted = useConsentGranted()

  // Primäre Google-Tag-ID: GA4 bevorzugt, sonst Google Ads allein.
  const googleTagId = GA_ID || GOOGLE_ADS_ID
  const loadGoogle = granted && Boolean(googleTagId)
  const loadMeta = granted && Boolean(META_PIXEL_ID)
  const pathname = usePathname()
  const loadClarity = useClarityLoaded(granted, pathname)

  if (!loadGoogle && !loadMeta && !loadClarity) return null

  return (
    <>
      {loadGoogle && (
        <>
          <Script
            id="ft-gtag-src"
            strategy="afterInteractive"
            src={`https://www.googletagmanager.com/gtag/js?id=${googleTagId}`}
          />
          <Script id="ft-gtag-init" strategy="afterInteractive">
            {`
              window.dataLayer = window.dataLayer || [];
              function gtag(){dataLayer.push(arguments);}
              window.gtag = gtag;
              gtag('js', new Date());
              ${GA_ID ? `gtag('config', '${GA_ID}');` : ''}
              ${GOOGLE_ADS_ID ? `gtag('config', '${GOOGLE_ADS_ID}');` : ''}
            `}
          </Script>
        </>
      )}

      {loadMeta && (
        <Script id="ft-meta-pixel" strategy="afterInteractive">
          {`
            !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?
            n.callMethod.apply(n,arguments):n.queue.push(arguments)};
            if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
            n.queue=[];t=b.createElement(e);t.async=!0;
            t.src=v;s=b.getElementsByTagName(e)[0];
            s.parentNode.insertBefore(t,s)}(window,document,'script',
            'https://connect.facebook.net/en_US/fbevents.js');
            fbq('init', '${META_PIXEL_ID}');
            fbq('track', 'PageView');
          `}
        </Script>
      )}

      {loadClarity && (
        <Script id="ft-clarity" strategy="afterInteractive">
          {`
            (function(c,l,a,r,i,t,y){
              c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};
              t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;
              y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);
            })(window, document, "clarity", "script", "${CLARITY_ID}");
            window.clarity('consentv2', { ad_Storage: 'granted', analytics_Storage: 'granted' });
          `}
        </Script>
      )}
      <ClarityPathGuard loaded={loadClarity} granted={granted} />

      <PageViewTracker enabled={granted} />
    </>
  )
}
