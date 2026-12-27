'use client'

import { trackEvent } from '@/lib/events'

/**
 * Ein Knopf für beides: Das Formular verbindet den Assistenten in diesem Tab,
 * der Startweg öffnet sich in einem neuen. Blockt der Browser den Tab, bleibt
 * die Mail mit demselben Link.
 */
export function AllowAndGetApp({ label, startHref }: { label: string; startHref: string }) {
  return (
    <button
      type="submit"
      name="decision"
      value="approve"
      onClick={() => {
        window.open(startHref, '_blank', 'noopener')
        trackEvent('assistant_get_app')
      }}
      className="ft-btn ft-btn--accent w-full"
    >
      {label}
    </button>
  )
}
