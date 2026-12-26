import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import createIntlMiddleware from 'next-intl/middleware'
import { routing } from '@/i18n/routing'
import { PUBLIC_CORS_HEADERS } from '@/lib/mcp/http'

const intlMiddleware = createIntlMiddleware(routing)

// Alte Vercel-Produktions-URL vor dem Domain-Umzug auf frame-train.com.
// Nur dieser exakte Host wird umgeleitet, NICHT *.vercel.app – sonst würden
// auch Preview-Deployments (frame-train-git-*.vercel.app) mit umgeleitet.
const LEGACY_HOST = 'frame-train.vercel.app'

// Nur diese Origins dürfen Anfragen MIT Cookies (Credentials) stellen. Andere
// Origins (Desktop-App, Admin-Tools) bekommen weiterhin CORS, aber ohne
// Credentials – sie authentifizieren sich per API-Key/Token, nicht per Cookie.
// So kann keine fremde Seite im Namen eingeloggter Nutzer Antworten lesen.
const CREDENTIAL_ORIGINS = new Set(
  [
    process.env.NEXT_PUBLIC_SITE_URL,
    'https://frame-train.com',
    'https://www.frame-train.com',
    process.env.NODE_ENV !== 'production' ? 'http://localhost:5001' : undefined,
  ].filter((o): o is string => Boolean(o)).map((o) => o.replace(/\/$/, ''))
)

export function middleware(request: NextRequest) {
  // Permanenter Redirect der alten Domain auf frame-train.com – konsolidiert
  // SEO-Signale und verhindert getrennte Cookies/Sessions durch Parallelbetrieb.
  // /api ausgenommen: Webhooks/OAuth-Callbacks werden direkt in den jeweiligen
  // Dashboards (Stripe, Google, GitHub) auf die neue Domain umgestellt.
  const hostname = request.headers.get('host') || ''
  if (hostname === LEGACY_HOST && !request.nextUrl.pathname.startsWith('/api')) {
    const url = new URL(request.url)
    url.protocol = 'https'
    url.hostname = 'frame-train.com'
    url.port = ''
    return NextResponse.redirect(url, 308)
  }

  // KI-Verbindungen (MCP/OAuth): oeffentliches CORS ohne Credentials – die
  // Clients authentifizieren sich per Bearer-Token, nicht per Cookie.
  const path = request.nextUrl.pathname
  if (path.startsWith('/.well-known/') || path === '/api/mcp' || path.startsWith('/api/oauth/')) {
    if (request.method === 'OPTIONS') {
      return new NextResponse(null, { status: 204, headers: PUBLIC_CORS_HEADERS })
    }
    const response = NextResponse.next()
    for (const [k, v] of Object.entries(PUBLIC_CORS_HEADERS)) response.headers.set(k, v)
    return response
  }

  // API-Routes: nur CORS, kein Locale-Routing (Backend-Endpunkte bleiben
  // unter /api/* ohne /de bzw. /en Präfix)
  if (request.nextUrl.pathname.startsWith('/api')) {
    const origin = request.headers.get('origin')

    const allowCredentials = !!origin && CREDENTIAL_ORIGINS.has(origin)

    if (request.method === 'OPTIONS') {
      const headers: Record<string, string> = {
        'Access-Control-Allow-Origin': origin || '*',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Admin-Token',
        'Access-Control-Max-Age': '86400',
        Vary: 'Origin',
      }
      if (allowCredentials) headers['Access-Control-Allow-Credentials'] = 'true'
      return new NextResponse(null, { status: 200, headers })
    }

    const response = NextResponse.next()
    if (origin) {
      response.headers.set('Access-Control-Allow-Origin', origin)
      response.headers.set('Vary', 'Origin')
      if (allowCredentials) response.headers.set('Access-Control-Allow-Credentials', 'true')
    }
    return response
  }

  // Alle anderen Routen: next-intl übernimmt Locale-Detection & Redirects
  // (z.B. /faq -> /de/faq, /en/faq bleibt /en/faq)
  return intlMiddleware(request)
}

export const config = {
  matcher: [
    '/api/:path*',
    '/.well-known/:path*',
    // next-intl-Standard-Matcher: alles außer _next, statische Dateien etc.
    '/((?!_next|_vercel|.*\\..*).*)',
  ],
}
