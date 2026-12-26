import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { sha256Hex } from '@/lib/mcp/crypto'
import { issueDeviceKey, parseDevice } from '@/lib/desktop-login'

export const dynamic = 'force-dynamic'

// Schritt 2: Die App fragt nach, ob im Browser bestätigt wurde. Kein Rate-Limit
// nötig: Der Code hat 256 Bit und ist nicht zu erraten.
export async function POST(req: NextRequest) {
  const { deviceCode } = (await req.json().catch(() => null)) ?? {}
  if (typeof deviceCode !== 'string' || !deviceCode.startsWith('ftdc_') || deviceCode.length > 100) {
    return NextResponse.json({ status: 'expired' })
  }

  const request = await prisma.desktopLoginRequest.findUnique({
    where: { deviceCodeHash: sha256Hex(deviceCode) },
    include: { user: { select: { id: true, email: true } } },
  })
  if (!request || request.expiresAt < new Date() || request.status === 'consumed') {
    return NextResponse.json({ status: 'expired' })
  }
  if (request.status === 'denied') return NextResponse.json({ status: 'denied' })
  const { user } = request
  const device = parseDevice(request)
  if (request.status !== 'approved' || !user || !device) return NextResponse.json({ status: 'pending' })

  // Einlösen und Schlüssel ausstellen gehören zusammen: genau einmal, auch bei
  // zwei gleichzeitigen Anfragen
  const apiKey = await prisma.$transaction(async (tx) => {
    const claimed = await tx.desktopLoginRequest.updateMany({
      where: { id: request.id, status: 'approved' },
      data: { status: 'consumed' },
    })
    return claimed.count === 1 ? issueDeviceKey(tx, user.id, device) : null
  })
  if (!apiKey) return NextResponse.json({ status: 'expired' })
  return NextResponse.json({ status: 'approved', apiKey, userId: user.id, email: user.email })
}
