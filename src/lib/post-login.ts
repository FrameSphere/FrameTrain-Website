// Ruecksprung nach dem Login (z. B. zur OAuth-Zustimmung fuer KI-Verbindungen).
// Nur relative Pfade auf dieser Website – nie fremde Hosts (Open Redirect).

export const POST_LOGIN_COOKIE = 'post_login_next'

export function safeNextPath(raw: unknown): string | null {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > 4000) return null
  if (!raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/\\')) return null
  if (/[\u0000-\u001f\\]/.test(raw)) return null
  try {
    const u = new URL(raw, 'https://frame-train.invalid')
    if (u.host !== 'frame-train.invalid') return null
  } catch {
    return null
  }
  return raw
}

export const postLoginCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  maxAge: 60 * 15,
  path: '/',
}

// ─── Rueckweg zur Freigabe einer KI-Verbindung nach der Registrierung ────────
// Wer aus Claude/ChatGPT kommt und erst ein Konto anlegt, muss seine E-Mail
// bestaetigen und soll danach wieder bei der Freigabe landen. Der Rueckweg liegt
// im localStorage: Warteseite und Mail-Link koennen verschiedene Tabs sein.
// Dasselbe gilt fuer /connect: Dort wartet die frisch eingerichtete App.
// Nur fuer diese beiden; andere Ziele (z. B. /payment) laufen wie bisher.

const RETURN_KEY = 'ft_oauth_return'
export const OAUTH_RETURN_TTL_MS = 2 * 60 * 60 * 1000

/** Fuehrt der Rueckweg zur wartenden Desktop-App (statt zu einem KI-Assistenten)? */
export function isAppReturn(path: string | null | undefined): boolean {
  return !!path && /^(\/(de|en))?\/connect(\?|$)/.test(path)
}

/** Geprueftes Ziel, wenn `raw` zur KI-Freigabe oder zur App-Verbindung fuehrt, sonst null. */
export function oauthReturnPath(raw: unknown): string | null {
  const path = safeNextPath(raw)
  if (!path) return null
  const pathname = new URL(path, 'https://frame-train.invalid').pathname
  return /^(\/(de|en))?\/(oauth\/authorize|connect)$/.test(pathname) ? path : null
}

export function pendingVerificationHref(next?: unknown): string {
  const back = oauthReturnPath(next)
  return back ? `/verify-email/pending?next=${encodeURIComponent(back)}` : '/verify-email/pending'
}

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
function browserStore(): Store | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage
  } catch {
    return null
  }
}

export function rememberOauthReturn(raw: unknown, now = Date.now(), store = browserStore()) {
  const path = oauthReturnPath(raw)
  if (!path || !store) return
  try {
    store.setItem(RETURN_KEY, JSON.stringify({ path, at: now }))
  } catch {}
}

export function readOauthReturn(now = Date.now(), store = browserStore()): string | null {
  try {
    const saved = JSON.parse(store?.getItem(RETURN_KEY) ?? 'null')
    if (!saved || typeof saved.at !== 'number' || now - saved.at > OAUTH_RETURN_TTL_MS || saved.at > now) return null
    return oauthReturnPath(saved.path)
  } catch {
    return null
  }
}

export function clearOauthReturn(store = browserStore()) {
  try {
    store?.removeItem(RETURN_KEY)
  } catch {}
}
