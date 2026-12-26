import { NextRequest, NextResponse } from 'next/server'
import { POST_LOGIN_COOKIE, postLoginCookieOptions, safeNextPath } from '@/lib/post-login'
import { prisma } from '@/lib/prisma'
import { grantTrialIfEligible } from '@/lib/trial'
import { signToken } from '@/lib/auth'
import { CURRENT_TERMS_VERSION } from '@/lib/legal-version'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const code = searchParams.get('code')
  const state = searchParams.get('state')
  const error = searchParams.get('error')

  const appUrl = process.env.NEXT_PUBLIC_URL || 'http://localhost:5001'

  if (error || !code) {
    return NextResponse.redirect(`${appUrl}/login?error=framesphere_cancelled`)
  }

  // CSRF check
  const storedState = req.cookies.get('fs_sso_state')?.value
  if (!storedState || storedState !== state) {
    return NextResponse.redirect(`${appUrl}/login?error=framesphere_state_mismatch`)
  }

  try {
    const framesphereApiUrl = process.env.FRAMESPHERE_API_URL || 'https://framesphere-backend.vercel.app/api'
    const clientId = process.env.FRAMESPHERE_CLIENT_ID || 'frametrain'
    const clientSecret = process.env.FRAMESPHERE_CLIENT_SECRET

    if (!clientSecret) {
      console.error('FRAMESPHERE_CLIENT_SECRET not set')
      return NextResponse.redirect(`${appUrl}/login?error=framesphere_misconfigured`)
    }

    // Exchange code for FrameSphere user
    const tokenRes = await fetch(`${framesphereApiUrl}/sso/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, client_id: clientId, client_secret: clientSecret }),
    })

    if (!tokenRes.ok) {
      console.error('FrameSphere token exchange failed:', await tokenRes.text())
      return NextResponse.redirect(`${appUrl}/login?error=framesphere_failed`)
    }

    const { user: fsUser } = await tokenRes.json()

    if (!fsUser?.email) {
      console.error('FrameSphere returned user without email')
      return NextResponse.redirect(`${appUrl}/login?error=framesphere_failed`)
    }

    // Find or create local FrameTrain user
    let isNewUser = false
    let user = await prisma.user.findFirst({ where: { framesphereUserId: fsUser.id } })

    if (!user) {
      user = await prisma.user.findUnique({ where: { email: fsUser.email } })
      if (user) {
        // Link existing FrameTrain account to FrameSphere
        user = await prisma.user.update({
          where: { id: user.id },
          data: {
            framesphereUserId: fsUser.id,
            name: user.name || fsUser.name || null,
            provider: user.provider || 'framesphere',
            // FrameSphere bürgt für die E-Mail-Adresse – auch bei bereits
            // bestehenden, per Passwort registrierten aber noch unverifizierten Accounts.
            emailVerified: true,
            emailVerifiedAt: user.emailVerifiedAt ?? new Date(),
            // Der SSO-Weg ist auf Login-/Registrierungsseite erst nach
            // Zustimmung anklickbar – Zeitstempel dokumentiert das.
            termsAcceptedAt: user.termsAcceptedAt ?? new Date(),
            // Nur die Erstzustimmung setzt die Version. Eine veraltete Fassung
            // wird hier NICHT hochgesetzt – das passiert ausschließlich über
            // den Zustimmungsschritt im Dashboard (/api/user/accept-terms).
            ...(user.termsAcceptedAt ? {} : { termsVersion: CURRENT_TERMS_VERSION }),
          },
        })
      } else {
        // Brand new user via FrameSphere SSO
        isNewUser = true
        user = await prisma.user.create({
          data: {
            email: fsUser.email,
            name: fsUser.name || null,
            provider: 'framesphere',
            providerAccountId: fsUser.id,
            framesphereUserId: fsUser.id,
            emailVerified: true,
            emailVerifiedAt: new Date(),
            termsAcceptedAt: new Date(),
            termsVersion: CURRENT_TERMS_VERSION,
            emailLocale: req.cookies.get('NEXT_LOCALE')?.value === 'en' ? 'en' : 'de',
          },
        })
        // Neues SSO-Konto: 14 Tage Testphase ohne Zahlungsdaten
        if (await grantTrialIfEligible(user.id)) user = { ...user, hasPaid: true }
      }
    }

    // Sign JWT
    const token = signToken({ userId: user.id, email: user.email })

    // Neue Konten direkt in den Startweg, bestehende auf /sso-welcome –
    // ausser es wartet ein Ruecksprung (z. B. OAuth-Zustimmung).
    const nextPath = safeNextPath(req.cookies.get(POST_LOGIN_COOKIE)?.value)
    const response = NextResponse.redirect(`${appUrl}${nextPath ?? (isNewUser && user.hasPaid ? '/start?signup=framesphere' : '/sso-welcome')}`)
    response.cookies.delete(POST_LOGIN_COOKIE)

    response.cookies.set('auth-token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 60 * 60 * 24 * 7,
      path: '/',
    })

    response.cookies.delete('fs_sso_state')

    return response
  } catch (err) {
    console.error('FrameSphere SSO callback error:', err)
    return NextResponse.redirect(`${appUrl}/login?error=framesphere_server_error`)
  }
}
