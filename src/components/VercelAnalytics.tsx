'use client'

import { Analytics, type BeforeSendEvent } from '@vercel/analytics/next'
import { SpeedInsights } from '@vercel/speed-insights/next'

// ─── Vercel Web Analytics ─────────────────────────────────────────────────────
//
// Cookielos und ohne Cross-Site-Tracking, läuft daher unabhängig vom
// Cookie-Banner (anders als GA4/Meta in ./Analytics.tsx).
// Query-Parameter werden vor dem Senden entfernt, weil einige Routen
// sensible Werte in der URL tragen (verify-email?token=…,
// payment/success?session_id=…). Nur utm_* bleibt für die Kanal-Auswertung.
//
// Vercel Speed Insights misst Ladezeiten (Core Web Vitals) genauso cookielos
// und anonym. Dort wird die Query komplett entfernt, für Ladezeiten zählt nur
// die Seite.

function stripQuery(event: BeforeSendEvent): BeforeSendEvent {
  const url = new URL(event.url)
  for (const key of Array.from(url.searchParams.keys())) {
    if (!key.startsWith('utm_')) url.searchParams.delete(key)
  }
  return { ...event, url: url.toString() }
}

function stripAllQuery<T extends { url: string }>(event: T): T {
  const url = new URL(event.url)
  url.search = ''
  return { ...event, url: url.toString() }
}

export function VercelAnalytics() {
  return (
    <>
      <Analytics beforeSend={stripQuery} />
      <SpeedInsights beforeSend={stripAllQuery} />
    </>
  )
}
