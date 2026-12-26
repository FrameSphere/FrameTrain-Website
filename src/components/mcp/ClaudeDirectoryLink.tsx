'use client'

import type { ReactNode } from 'react'
import { CLAUDE_DIRECTORY_URL } from '@/lib/mcp/links'
import { trackEvent } from '@/lib/events'

/** Link zum Eintrag im Claude-Verzeichnis; zaehlt, von welcher Stelle geklickt wird. */
export function ClaudeDirectoryLink({ from, className, children }: { from: string; className?: string; children: ReactNode }) {
  return (
    <a
      href={CLAUDE_DIRECTORY_URL}
      target="_blank"
      rel="noopener noreferrer"
      className={className}
      onClick={() => trackEvent('claude_directory_click', { from })}
    >
      {children}
    </a>
  )
}
