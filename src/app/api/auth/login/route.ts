import { NextRequest, NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { prisma } from '@/lib/prisma'
import { signToken, setAuthCookie } from '@/lib/auth'
import { CURRENT_TERMS_VERSION } from '@/lib/legal-version'
import { rateLimit, getClientIp } from '@/lib/rate-limit'

// Gültiger bcrypt-Hash eines zufälligen Werts: Bei unbekannter E-Mail wird
// trotzdem verglichen, damit die Antwortzeit nicht verrät, ob es das Konto gibt.
const DUMMY_HASH = '$2a$10$CwTycUXWue0Thq9StjUM0uJ8.b1tQvVhYQ5o0/6sQ5S7Zx8ZQdQ6G'

// Eine Meldung für alle Fehlschläge (unbekannte E-Mail, falsches Passwort,
// Konto nur per Google/GitHub) – sonst ließe sich abfragen, welche Konten existieren.
const INVALID_CREDENTIALS =
  'Ungültige Anmeldedaten. Falls du dich mit Google, GitHub oder FrameSphere registriert hast, melde dich bitte darüber an.'

// Force dynamic rendering
export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const { email, password, acceptedTerms } = body

    if (typeof email !== 'string' || typeof password !== 'string' || !email || !password) {
      return NextResponse.json(
        { error: 'E-Mail und Passwort sind erforderlich' },
        { status: 400 }
      )
    }

    // Zustimmung ist Voraussetzung für den Login – auch für Accounts, die vor
    // Einführung der Checkbox angelegt wurden. Die Prüfung läuft bewusst vor
    // dem Passwort-Check: sie verrät nichts über die Existenz des Accounts.
    if (acceptedTerms !== true) {
      return NextResponse.json(
        {
          error: 'Bitte stimme den AGB und der Datenschutzerklärung zu, um dich anzumelden.',
          code: 'consent_required',
        },
        { status: 400 }
      )
    }

    // Brute-Force-Schutz: pro IP und pro Konto begrenzen
    const ip = getClientIp(req.headers)
    const byIp = await rateLimit(`login:ip:${ip}`, 20, 15 * 60 * 1000)
    const byEmail = await rateLimit(`login:email:${email.trim().toLowerCase()}`, 10, 15 * 60 * 1000)
    if (!byIp.ok || !byEmail.ok) {
      const retryAfter = Math.max(byIp.retryAfterSeconds, byEmail.retryAfterSeconds)
      return NextResponse.json(
        { error: `Zu viele Anmeldeversuche. Bitte warte ${Math.ceil(retryAfter / 60)} Minuten.`, code: 'rate_limited' },
        { status: 429, headers: { 'Retry-After': String(retryAfter) } }
      )
    }

    // Find user
    const user = await prisma.user.findUnique({
      where: { email },
    })

    // Immer einen bcrypt-Vergleich ausführen (gleiche Laufzeit für alle Fälle)
    const validPassword = await bcrypt.compare(password, user?.passwordHash || DUMMY_HASH)

    if (!user || !user.passwordHash || !validPassword) {
      return NextResponse.json(
        { error: INVALID_CREDENTIALS },
        { status: 401 }
      )
    }

    // Zustimmung dokumentieren: Bestandsaccounts ohne termsAcceptedAt bekommen
    // beim ersten Login mit Checkbox einen Zeitstempel, spätere Logins lassen
    // den ursprünglichen Zeitpunkt unangetastet.
    if (!user.termsAcceptedAt) {
      await prisma.user.update({
        where: { id: user.id },
        // Nur Erstzustimmung – eine veraltete Version setzt der Login nicht
        // hoch, dafür gibt es den Zustimmungsschritt im Dashboard.
        data: { termsAcceptedAt: new Date(), termsVersion: CURRENT_TERMS_VERSION },
      })
    }

    // Generate JWT token
    const token = signToken({
      userId: user.id,
      email: user.email,
    })

    // Set cookie
    await setAuthCookie(token)

    return NextResponse.json({
      message: 'Login erfolgreich',
      user: {
        id: user.id,
        email: user.email,
        emailVerified: user.emailVerified,
        hasPaid: user.hasPaid,
      },
    }, {
      headers: {
        'Set-Cookie': `auth-token=${token}; HttpOnly; Path=/; Max-Age=${60 * 60 * 24 * 7}; SameSite=Lax${process.env.NODE_ENV === 'production' ? '; Secure' : ''}`
      }
    })
  } catch (error) {
    console.error('Login error:', error)

    if (error instanceof Error) {
      console.error('Error message:', error.message)
      console.error('Error stack:', error.stack)
      if ('code' in error) {
        console.error('Error code:', (error as any).code)
      }
    }

    return NextResponse.json(
      {
        error: 'Ein Fehler ist aufgetreten',
        details: process.env.NODE_ENV === 'development' ? String(error) : undefined
      },
      { status: 500 }
    )
  }
}
