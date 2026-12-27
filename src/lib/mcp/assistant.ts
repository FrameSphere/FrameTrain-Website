// Anzeigename eines verbundenen KI-Assistenten. Bewusst nur bekannte Namen:
// clientName kommt aus der Registrierung des Clients und ist frei waehlbar.

const NAMES: [RegExp, string][] = [
  [/claude\.ai|claude\.com|anthropic|\bclaude\b/, 'Claude'],
  [/chatgpt\.com|openai\.com|\bopenai\b|\bchatgpt\b/, 'ChatGPT'],
]

/** Rücksprung wirklich zu Claude oder ChatGPT? Nur der Host zählt, nicht der frei wählbare Name. */
export function isKnownAssistantHost(host: string): boolean {
  return /^([a-z0-9-]+\.)*(claude\.ai|claude\.com|chatgpt\.com|openai\.com)$/i.test(host)
}

export function assistantName(...hints: (string | null | undefined)[]): string | null {
  const s = hints.filter(Boolean).join(' ').toLowerCase()
  return NAMES.find(([re]) => re.test(s))?.[1] ?? null
}
