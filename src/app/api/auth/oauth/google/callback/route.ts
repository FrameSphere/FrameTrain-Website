import { NextRequest, NextResponse } from 'next/server'
import { POST_LOGIN_COOKIE, postLoginCookieOptions, safeNextPath } from '@/lib/post-login'
import { prisma } from '@/lib/prisma'
import { grantTrialIfEligible } from '@/lib/trial'
import { signToken } from '@/lib/auth'
import { CURRENT_TERMS_VERSION } from '@/lib/legal-version'

export const dynamic = 'force-dynamic'

// State-Param parsen: { source: 'login' | 'register', nonce: string }
function parseState(state: string | null): { source: string; nonce: string | null } {
  try {
    if (!state) return { source: 'login', nonce: null }
    const decoded = JSON.parse(Buffer.from(state, 'base64url').toString('utf-8'))
    return {
      source: decoded.source === 'register' ? 'register' : 'login',
      nonce: typeof decoded.nonce === 'string' ? decoded.nonce : null,
    }
  } catch {
    return { source: 'login', nonce: null }
  }
}

export async function GET(req: NextRequest) {
  const baseUrl = process.env.NEXT_PUBLIC_URL || 'http://localhost:5001'
  const redirectUri = `${baseUrl}/api/auth/oauth/google/callback`

  try {
    const { searchParams } = new URL(req.url)
    const code = searchParams.get('code')
    const error = searchParams.get('error')
    const rawState = searchParams.get('state')
    const { source, nonce } = parseState(rawState)
    const errorBase = `${baseUrl}/${source}`

    if (error || !code) {
      return NextResponse.redirect(`${errorBase}?error=oauth_cancelled`)
    }

    // CSRF check: das im state mitgegebene Nonce muss mit dem Cookie
    // übereinstimmen, das beim Start des Flows gesetzt wurde. Ohne diese
    // Prüfung könnte ein Angreifer ein Opfer per CSRF in eine fremde
    // (vom Angreifer kontrollierte) OAuth-Session einloggen (Login-CSRF).
    const storedNonce = req.cookies.get('oauth_state')?.value
    if (!storedNonce || !nonce || storedNonce !== nonce) {
      return NextResponse.redirect(`${errorBase}?error=oauth_cancelled`)
    }

    // Exchange code for tokens
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: process.env.GOOGLE_CLIENT_ID!,
        client_secret: process.env.GOOGLE_CLIENT_SECRET!,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }),
    })

    if (!tokenRes.ok) {
      console.error('Google token exchange failed:', await tokenRes.text())
      return NextResponse.redirect(`${errorBase}?error=oauth_failed`)
    }

    const tokens = await tokenRes.json()

    // Get user info from Google
    const userRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    })

    if (!userRes.ok) {
      return NextResponse.redirect(`${errorBase}?error=oauth_failed`)
    }

    const googleUser = await userRes.json()
    // googleUser: { sub, email, name, picture, ... }

    if (!googleUser.email) {
      return NextResponse.redirect(`${errorBase}?error=no_email`)
    }

    // Upsert user: find by provider+id or by email
    // Für das Funnel-Tracking: nur echte Neuregistrierungen sollen später ein
    // sign_up-Event auslösen, nicht jeder OAuth-Login.
    let isNewUser = false
    let user = await prisma.user.findFirst({
      where: {
        OR: [
          { provider: 'google', providerAccountId: googleUser.sub },
          { email: googleUser.email },
        ],
      },
    })

    if (user) {
      // Update provider info falls noch nicht gesetzt ODER die providerAccountId noch nicht stimmt
      // (verhindert Ghost-Sessions bei mehrfachem OAuth-Login)
      if (
        user.provider !== 'google' ||
        user.providerAccountId !== googleUser.sub ||
        !user.emailVerified ||
        !user.termsAcceptedAt
      ) {
        user = await prisma.user.update({
          where: { id: user.id },
          data: {
            provider: 'google',
            providerAccountId: googleUser.sub,
            name: user.name || googleUser.name || null,
            // Google bürgt für die E-Mail-Adresse – auch bei bereits bestehenden,
            // per Passwort registrierten aber noch unverifizierten Accounts.
            emailVerified: true,
            emailVerifiedAt: user.emailVerifiedAt ?? new Date(),
            // Login- und Registrierungsseite geben den OAuth-Weg erst nach
            // Zustimmung frei – Zeitstempel dokumentiert das.
            termsAcceptedAt: user.termsAcceptedAt ?? new Date(),
            // Nur die Erstzustimmung setzt die Version. Eine veraltete Fassung
            // wird hier NICHT hochgesetzt – das passiert ausschließlich über
            // den Zustimmungsschritt im Dashboard (/api/user/accept-terms).
            ...(user.termsAcceptedAt ? {} : { termsVersion: CURRENT_TERMS_VERSION }),
          },
        })
      }
    } else {
      // Create new user
      isNewUser = true
      user = await prisma.user.create({
        data: {
          email: googleUser.email,
          name: googleUser.name || null,
          provider: 'google',
          providerAccountId: googleUser.sub,
          emailVerified: true,
          emailVerifiedAt: new Date(),
          termsAcceptedAt: new Date(),
          termsVersion: CURRENT_TERMS_VERSION,
          emailLocale: req.cookies.get('NEXT_LOCALE')?.value === 'en' ? 'en' : 'de',
        },
      })
      // Neues, vom Anbieter bestätigtes Konto: 14 Tage Testphase ohne Zahlungsdaten
      if (await grantTrialIfEligible(user.id)) user = { ...user, hasPaid: true }
    }

    // Sign JWT and set cookie
    const token = signToken({ userId: user.id, email: user.email })
    const cookieValue = `auth-token=${token}; HttpOnly; Path=/; Max-Age=${60 * 60 * 24 * 7}; SameSite=Lax${process.env.NODE_ENV === 'production' ? '; Secure' : ''}`

    // Neue Konten (mit Testphase) → /start: laden, installieren, anmelden.
    // Bestehende Nutzer mit Zugang → /dashboard, ohne Zugang → /payment.
    // ?signup=google signalisiert der Zielseite eine Neuregistrierung — sie
    // feuert daraufhin (nur mit Consent) genau ein sign_up-Event.
    const nextPath = safeNextPath(req.cookies.get(POST_LOGIN_COOKIE)?.value)
    const destination =
      nextPath ?? (!user.hasPaid ? '/payment' : isNewUser ? '/start' : '/dashboard') + (isNewUser ? '?signup=google' : '')

    const response = NextResponse.redirect(`${baseUrl}${destination}`, {
      headers: { 'Set-Cookie': cookieValue },
    })
    response.cookies.delete('oauth_state')
    response.cookies.delete(POST_LOGIN_COOKIE)
    return response
  } catch (err) {
    console.error('Google OAuth callback error:', err)
    // source ist hier nicht verfügbar, fallback auf /login
    const baseUrl = process.env.NEXT_PUBLIC_URL || 'http://localhost:5001'
    return NextResponse.redirect(`${baseUrl}/login?error=server_error`)
  }
}
