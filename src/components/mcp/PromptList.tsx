'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { Check, Copy } from 'lucide-react'

/** Beispiel-Prompts zum Kopieren (Dashboard "KI-Verbindungen" und Doku /docs/mcp). */
export function PromptList() {
  const t = useTranslations('AiConnections.prompts')
  const items = t.raw('items') as { label: string; text: string }[]
  const [copied, setCopied] = useState<number | null>(null)
  const copy = async (text: string, i: number) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(i)
      setTimeout(() => setCopied((c) => (c === i ? null : c)), 2000)
    } catch {}
  }
  return (
    <ul className="m-0 p-0 list-none divide-y divide-line">
      {items.map((p, i) => (
        <li key={p.label} className="flex items-start gap-4 py-4 first:pt-0 last:pb-0">
          <div className="flex-1 min-w-0">
            <p className="m-0 text-sm font-semibold text-ink">{p.label}</p>
            <p className="m-0 mt-1 text-sm text-ink-muted">{p.text}</p>
          </div>
          <button type="button" onClick={() => copy(p.text, i)} className="ft-btn ft-btn--ghost ft-btn--sm flex-shrink-0" aria-label={`${t('copy')}: ${p.label}`}>
            {copied === i ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            <span className="hidden sm:inline" aria-live="polite">{copied === i ? t('copied') : t('copy')}</span>
          </button>
        </li>
      ))}
    </ul>
  )
}
