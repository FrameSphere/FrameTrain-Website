import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getCurrentUser } from '@/lib/auth'
import { assistantName } from '@/lib/mcp/assistant'

// Force dynamic rendering
export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser()

    if (!user) {
      return NextResponse.json(
        { error: 'Nicht authentifiziert' },
        { status: 401 }
      )
    }

    // User-Details + Keys zusammen laden
    const dbUser = await prisma.user.findUnique({
      where: { id: user.userId },
      select: {
        hasPaid: true,
        subscriptionCancelAt: true,
        subscriptionTrialEnd: true,
        lifetimeAccess: true,
        promoAccessUntil: true,
        stripeSubscriptionId: true,
        provider: true,
        passwordHash: true,
        desktopPasswordHash: true,
        // Testphase = Gratiszugang ohne eingelösten Gutschein (siehe lib/trial.ts)
        _count: { select: { promoRedemptions: { where: { status: 'completed' } } } },
        apiKeys: {
          where: { seat: null }, // Business-Plätze stehen im Team-Bereich
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            key: true,
            kind: true,
            deviceName: true,
            os: true,
            appVersion: true,
            isActive: true,
            createdAt: true,
            lastUsedAt: true,
          },
        },
        mcpConnections: {
          where: { revokedAt: null },
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: { clientId: true, clientName: true },
        },
        // Fernzugriff lief schon einmal? Dann fehlt nach der Anmeldung nichts mehr
        mcpDevices: { select: { id: true }, take: 1 },
        appDownloads: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: { platform: true, format: true, version: true, createdAt: true },
        },
      },
    })

    if (!dbUser) {
      return NextResponse.json({ error: 'User nicht gefunden' }, { status: 404 })
    }

    const isOAuthUser = dbUser.provider !== 'email' && !dbUser.passwordHash
    const hasDesktopPassword = !!dbUser.desktopPasswordHash

    return NextResponse.json({
      apiKeys: dbUser.apiKeys
        .filter((k) => k.kind !== 'device')
        .map(({ id, key, isActive, createdAt, lastUsedAt }) => ({ id, key, isActive, createdAt, lastUsedAt })),
      // Geräte aus dem Browser-Login – ihr Schlüssel verlässt den Server nur einmal
      devices: dbUser.apiKeys
        .filter((k) => k.kind === 'device')
        .map(({ id, deviceName, os, appVersion, isActive, createdAt, lastUsedAt }) => ({
          id, deviceName, os, appVersion, isActive, createdAt, lastUsedAt,
        })),
      lastDownload: dbUser.appDownloads[0] ?? null,
      assistant: assistantName(dbUser.mcpConnections[0]?.clientId, dbUser.mcpConnections[0]?.clientName),
      remoteUsed: dbUser.mcpDevices.length > 0,
      hasPaid: dbUser.hasPaid,
      subscriptionCancelAt: dbUser.subscriptionCancelAt?.toISOString() ?? null,
      subscriptionTrialEnd: dbUser.subscriptionTrialEnd?.toISOString() ?? null,
      lifetimeAccess: dbUser.lifetimeAccess,
      promoAccessUntil: dbUser.promoAccessUntil?.toISOString() ?? null,
      hasSubscription: dbUser.stripeSubscriptionId !== null,
      isTrial:
        dbUser.promoAccessUntil !== null &&
        dbUser.stripeSubscriptionId === null &&
        !dbUser.lifetimeAccess &&
        dbUser._count.promoRedemptions === 0,
      isOAuthUser,
      hasDesktopPassword,
    })
  } catch (error) {
    console.error('Get keys error:', error)
    return NextResponse.json(
      { error: 'Ein Fehler ist aufgetreten' },
      { status: 500 }
    )
  }
}
