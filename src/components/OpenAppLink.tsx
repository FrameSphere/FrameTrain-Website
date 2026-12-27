'use client'

import type { ReactNode } from 'react'

/**
 * Öffnet die Desktop-App über frametrain:// (ab App 1.14.0, siehe lib/app-signing.ts).
 *
 * `login` startet dort zusätzlich die Anmeldung im Browser, falls niemand
 * angemeldet ist. Ob die App wirklich aufgeht, erfährt eine Website nie –
 * daneben gehört deshalb immer ein Hinweis, wie man sie von Hand öffnet.
 */
export function OpenAppLink({ to = 'open', onOpen, className, children }: {
  to?: 'open' | 'login'
  onOpen?: () => void
  className?: string
  children: ReactNode
}) {
  const href = `frametrain://${to}`
  return (
    <a
      href={href}
      className={className}
      onClick={(e) => {
        // Firefox ersetzt die Seite durch eine Fehlermeldung, wenn es die App
        // nicht kennt. Im unsichtbaren Rahmen bleibt die Seite stehen.
        if (/firefox/i.test(navigator.userAgent)) {
          e.preventDefault()
          const frame = document.createElement('iframe')
          frame.hidden = true
          frame.src = href
          document.body.appendChild(frame)
          setTimeout(() => frame.remove(), 3000)
        }
        onOpen?.()
      }}
    >
      {children}
    </a>
  )
}
