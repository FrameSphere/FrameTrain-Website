import { describe, expect, it } from 'vitest'
import { assistantName, isKnownAssistantHost } from '../assistant'

describe('assistant', () => {
  it('names only known assistants', () => {
    expect(assistantName('https://claude.ai/oauth/mcp-oauth-client-metadata', 'Claude')).toBe('Claude')
    expect(assistantName('abc', 'ChatGPT')).toBe('ChatGPT')
    expect(assistantName('abc', 'Cursor')).toBeNull()
    expect(assistantName(undefined, null)).toBeNull()
  })

  it('trusts the redirect host, not lookalikes', () => {
    expect(isKnownAssistantHost('claude.ai')).toBe(true)
    expect(isKnownAssistantHost('chatgpt.com')).toBe(true)
    for (const h of ['claude.ai.evil.com', 'evilclaude.ai', 'localhost:3000', 'claude.example']) expect(isKnownAssistantHost(h)).toBe(false)
  })
})
