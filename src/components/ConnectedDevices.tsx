'use client'

import { useState } from 'react'
import { Monitor } from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'

export interface ConnectedDevice {
  id: string
  deviceName: string | null
  os: string | null
  appVersion: string | null
  lastUsedAt: string | null
}

const OS_NAMES: Record<string, string> = { mac: 'macOS', windows: 'Windows', linux: 'Linux' }

/** Geräte, die sich über den Browser-Login verbunden haben (Dashboard). */
export function ConnectedDevices({ devices, onRemoved }: { devices: ConnectedDevice[]; onRemoved: (id: string) => void }) {
  const t = useTranslations('Dashboard.devices')
  const locale = useLocale()
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState(false)
  if (devices.length === 0 && !error) return null

  const remove = async (d: ConnectedDevice) => {
    if (!confirm(t('confirm', { device: d.deviceName || 'FrameTrain' }))) return
    setBusy(d.id)
    setError(false)
    try {
      const res = await fetch(`/api/keys/devices/${d.id}`, { method: 'DELETE', credentials: 'include' })
      if (!res.ok && res.status !== 404) throw new Error()
      onRemoved(d.id)
    } catch {
      setError(true)
    } finally {
      setBusy(null)
    }
  }

  return (
    <section className="bg-surface border border-line rounded-lg p-6 sm:p-8 mb-8" aria-labelledby="devices-title">
      <h2 id="devices-title" className="m-0 flex items-center gap-3 text-2xl font-semibold text-ink">
        <Monitor className="w-6 h-6 text-indigo-text" aria-hidden="true" />
        {t('title')}
      </h2>
      <p className="mt-2 mb-0 text-sm text-ink-muted">{t('text')}</p>
      {error && <p role="alert" className="mt-4 mb-0 text-sm text-danger">{t('error')}</p>}
      <ul className="mt-5 mb-0 p-0 list-none border-t border-line">
        {devices.map((d) => (
          <li key={d.id} className="py-4 border-b border-line flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="m-0 font-semibold text-ink break-words">{d.deviceName}</p>
              <p className="m-0 mt-1 text-sm text-ink-muted">
                {[
                  d.os && OS_NAMES[d.os],
                  d.appVersion && t('version', { version: d.appVersion }),
                  d.lastUsedAt && t('lastUsed', { date: new Date(d.lastUsedAt).toLocaleDateString(locale === 'de' ? 'de-DE' : 'en-US') }),
                ].filter(Boolean).join(' · ')}
              </p>
            </div>
            <button type="button" onClick={() => remove(d)} disabled={busy === d.id} className="ft-btn ft-btn--ghost ft-btn--sm !h-11 flex-none">
              {t('remove')}
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
