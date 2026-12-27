import { NextRequest, NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { prisma } from '@/lib/prisma'
import { rateLimit, getClientIp } from '@/lib/rate-limit'
import { CURRENT_TERMS_VERSION } from '@/lib/legal-version'
import { issueDeviceKey, parseDevice } from '@/lib/desktop-login'
import { freeAccessUntil } from '@/lib/free-access'
import { cleanDeviceName, decideDevice, isTeamRole, teamHasAccess, type TeamInfo } from '@/lib/team'

// Force dynamic rendering
export const dynamic = 'force-dynamic'

// Zentrales Rate-Limit (gemeinsam für alle Server-Instanzen, siehe lib/rate-limit)
const MAX_ATTEMPTS = 5
// Ohne Passwort (Geräteschlüssel) gibt es nichts zu raten, jeder App-Start zählt aber mit
const MAX_ATTEMPTS_NO_PASSWORD = 60
const WINDOW_MS = 15 * 60 * 1000 // 15 minutes

async function checkRateLimit(identifier: string, max: number): Promise<{ allowed: boolean; retryAfter?: number }> {
  const result = await rateLimit(`validate-credentials:${identifier}`, max, WINDOW_MS)
  return result.ok ? { allowed: true } : { allowed: false, retryAfter: result.retryAfterSeconds }
}

export async function POST(req: NextRequest) {
  try {
    // Get client IP for rate limiting
    const clientIp = getClientIp(req.headers)

    // Parse request body
    const body = await req.json()
    const { apiKey, password, deviceId, deviceName, takeover } = body

    // API-Key ist immer erforderlich; Passwort nur für Email-Accounts
    if (!apiKey) {
      return NextResponse.json(
        { 
          error: 'API-Key ist erforderlich',
          isValid: false 
        },
        { status: 400 }
      )
    }

    // Check rate limit
    // Pro IP und Schluessel: In einer Firma melden sich bis zu 5 Personen hinter
    // derselben IP an (jeder App-Start zaehlt) — die sollen sich nicht
    // gegenseitig aussperren. Passwort-Raten bleibt je Schluessel begrenzt.
    const rateLimitCheck = await checkRateLimit(
      `${clientIp}|${String(apiKey).slice(0, 24)}${password ? '' : '|ohne-passwort'}`,
      password ? MAX_ATTEMPTS : MAX_ATTEMPTS_NO_PASSWORD
    )
    if (!rateLimitCheck.allowed) {
      return NextResponse.json(
        { 
          error: `Zu viele Versuche. Bitte warte ${rateLimitCheck.retryAfter} Sekunden.`,
          code: 'rate_limited',
          isValid: false 
        },
        { 
          status: 429,
          headers: {
            'Retry-After': String(rateLimitCheck.retryAfter)
          }
        }
      )
    }

    // 1. Validate API-Key format
    if (typeof apiKey !== 'string' || !apiKey.startsWith('ft_') || apiKey.length < 24) {
      return NextResponse.json(
        { 
          error: 'Ungültiges API-Key Format',
          isValid: false 
        },
        { status: 400 }
      )
    }

    // 2. Find API key in database
    const apiKeyRecord = await prisma.apiKey.findUnique({
      where: { key: apiKey },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            passwordHash: true,
            desktopPasswordHash: true,
            hasPaid: true,
            lifetimeAccess: true,
            promoAccessUntil: true,
            stripeSubscriptionId: true,
            termsAcceptedAt: true,
            termsVersion: true,
            diagnosticsConsent: true,
            ownedTeam: { select: { id: true, name: true, seatLimit: true, accessUntil: true } },
          }
        },
        // Business-Platz: eigener Schluessel einer Person im Team des Inhabers
        seat: {
          include: { team: { select: { id: true, name: true, seatLimit: true, accessUntil: true } } },
        },
      }
    })

    if (!apiKeyRecord) {
      return NextResponse.json(
        { 
          error: 'API-Key nicht gefunden oder ungültig',
          code: 'invalid_key',
          isValid: false 
        },
        { status: 401 }
      )
    }

    // 3. Check if key is active (gesperrter Business-Platz mit eigener Meldung)
    if (apiKeyRecord.seat && !apiKeyRecord.seat.isActive) {
      return NextResponse.json(
        { error: 'Dieser Platz wurde vom Team-Inhaber gesperrt.', isValid: false, seatLocked: true },
        { status: 401 }
      )
    }

    // Team: Abo des Inhabers oder Rechnung bis accessUntil
    const seat = apiKeyRecord.seat
    const team = seat ? seat.team : apiKeyRecord.user.ownedTeam
    const hasAccess = team
      ? teamHasAccess(apiKeyRecord.user.hasPaid, team.accessUntil)
      : apiKeyRecord.user.hasPaid

    // 3b. Geräteschlüssel aus dem Browser-Login: gilt ohne Passwort, aber nur
    // für sein Gerät (Vertrag: docs/desktop-login-contract.md)
    const isDevice = apiKeyRecord.kind === 'device'
    if (isDevice) {
      if (apiKeyRecord.deviceId !== deviceId) {
        return NextResponse.json(
          { error: 'Diese Anmeldung gehört zu einem anderen Gerät.', code: 'device_mismatch', isValid: false },
          { status: 401 }
        )
      }
      if (!hasAccess) {
        return NextResponse.json(
          { error: 'Deine Testphase oder dein Abo ist beendet.', code: 'access_expired', isValid: false },
          { status: 403 }
        )
      }
    }

    if (!apiKeyRecord.isActive) {
      return NextResponse.json(
        { 
          error: 'API-Key ist deaktiviert',
          // Beim Ablauf von Test oder Abo werden auch die Schlüssel gesperrt
          code: hasAccess ? 'invalid_key' : 'access_expired',
          ...(!hasAccess && seat ? { seat: true } : {}),
          isValid: false 
        },
        { status: 401 }
      )
    }

    // 4. Check if key is expired
    if (apiKeyRecord.expiresAt && apiKeyRecord.expiresAt < new Date()) {
      return NextResponse.json(
        { 
          error: 'API-Key ist abgelaufen',
          code: 'invalid_key',
          isValid: false 
        },
        { status: 401 }
      )
    }

    // 4b. Business-Platz: Passwort noch nicht festgelegt
    if (seat) {
      if (!seat.desktopPasswordHash) {
        return NextResponse.json(
          {
            error: 'Lege für deinen Platz ein eigenes Passwort fest.',
            isValid: false,
            needsSeatPassword: true,
            seatName: seat.name,
            teamName: seat.team.name,
          },
          { status: 403 }
        )
      }
    }

    // 5. Verify password
    // Business-Platz: eigenes Passwort der Person. Sonst Priorität:
    // desktopPasswordHash (gesetzt via Dashboard) > passwordHash (Email-Accounts)
    const { desktopPasswordHash, passwordHash } = apiKeyRecord.user
    const hashToCheck = seat ? seat.desktopPasswordHash : (desktopPasswordHash || passwordHash)

    if (!isDevice) {
      if (!hashToCheck) {
        // OAuth-User ohne gesetztes Desktop-Passwort
        return NextResponse.json(
          {
            error: 'Kein Desktop-Passwort gesetzt. Bitte besuche frame-train.com/dashboard und setze ein Desktop-Passwort unter "Desktop-App".',
            isValid: false,
            needsDesktopPassword: true,
          },
          { status: 403 }
        )
      }

      if (!password) {
        return NextResponse.json(
          {
            error: 'Passwort ist erforderlich',
            code: 'password_required',
            isValid: false
          },
          { status: 400 }
        )
      }

      const passwordValid = await bcrypt.compare(password, hashToCheck)
      if (!passwordValid) {
        return NextResponse.json(
          {
            error: 'Falsches Passwort',
            code: 'wrong_password',
            isValid: false
          },
          { status: 401 }
        )
      }
    }

    // 6. Check if user has paid
    if (!hasAccess) {
      return NextResponse.json(
        { 
          error: 'Account ist nicht aktiv. Bitte schließe eine Lizenz ab.',
          code: 'access_expired',
          // Die App verweist einen Business-Platz an den Inhaber statt zur Zahlung
          ...(seat ? { seat: true } : {}),
          isValid: false 
        },
        { status: 403 }
      )
    }

    // 6b. Ein Platz ist nur auf einem Geraet gleichzeitig aktiv
    if (seat) {
      const decision = decideDevice(seat, deviceId, takeover === true)
      if (decision.kind === 'needs_device') {
        return NextResponse.json(
          { error: 'Bitte aktualisiere FrameTrain, um dich mit einem Team-Platz anzumelden.', isValid: false },
          { status: 426 }
        )
      }
      if (decision.kind === 'in_use') {
        return NextResponse.json(
          {
            error: `Dein Platz wird gerade auf „${decision.deviceName}“ genutzt.`,
            isValid: false,
            seatInUse: true,
            deviceName: decision.deviceName,
          },
          { status: 409 }
        )
      }
      await prisma.teamSeat.update({
        where: { id: seat.id },
        data: { deviceId: deviceId as string, deviceName: cleanDeviceName(deviceName), lastSeenAt: new Date() },
      })
    }

    // 7. Update last_used_at
    const device = parseDevice(body)
    await prisma.apiKey.update({
      where: { id: apiKeyRecord.id },
      data: {
        lastUsedAt: new Date(),
        ...(isDevice && device ? { deviceName: device.deviceName, os: device.os, appVersion: device.appVersion } : {}),
      }
    })

    // 7b. Bestehende Nutzer umstellen: Die neue App tauscht Key + Passwort
    // einmalig gegen einen Geräteschlüssel. Business-Plätze behalten ihren Weg.
    const deviceKey =
      body.issueDeviceKey === true && !isDevice && !seat && device
        ? await issueDeviceKey(prisma, apiKeyRecord.user.id, device)
        : undefined

    const teamInfo: TeamInfo | null = team
      ? {
          id: team.id,
          name: team.name,
          seatLimit: team.seatLimit,
          role: seat ? (isTeamRole(seat.role) ? seat.role : 'member') : 'admin',
          isOwner: !seat,
          seatId: seat ? seat.id : null,
        }
      : null

    // 8. Return success
    return NextResponse.json({
      isValid: true,
      userId: apiKeyRecord.user.id,
      email: apiKeyRecord.user.email,
      // Einwilligungen aus der Registrierung — die App übernimmt sie als Standard
      // AGB-Zustimmung zählt nur für die aktuelle Fassung; termsUpdated = früher
      // zugestimmt, aber einer älteren Fassung (App zeigt "AGB aktualisiert").
      // Business-Platz: AGB gelten ueber den Vertrag mit dem Unternehmen
      termsAccepted: seat ? true : apiKeyRecord.user.termsVersion === CURRENT_TERMS_VERSION,
      termsUpdated: seat ? false : !!apiKeyRecord.user.termsAcceptedAt && apiKeyRecord.user.termsVersion !== CURRENT_TERMS_VERSION,
      diagnosticsConsent: apiKeyRecord.user.diagnosticsConsent,
      // Business: Team, Rolle und Platz; null = Einzelkonto
      team: teamInfo,
      memberName: seat ? seat.name : null,
      // Ende des kostenlosen Zugangs für die Erinnerung in der App; null = Abo,
      // dauerhafter Zugang oder Team
      freeUntil: team ? null : freeAccessUntil(apiKeyRecord.user),
      ...(deviceKey ? { deviceKey } : {}),
      message: 'Validierung erfolgreich'
    })

  } catch (error) {
    console.error('Credential validation error:', error)
    
    return NextResponse.json(
      { 
        error: 'Ein interner Fehler ist aufgetreten',
        isValid: false
      },
      { status: 500 }
    )
  }
}

// Health check endpoint
export async function GET() {
  return NextResponse.json({
    status: 'ok',
    service: 'desktop-credential-validation',
    timestamp: new Date().toISOString()
  })
}
