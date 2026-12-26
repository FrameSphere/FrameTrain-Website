import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

export const dynamic = 'force-dynamic'

// Bewusstes Abmelden in der App: löscht nur den Schlüssel dieses Geräts,
// nie den Konto-Schlüssel aus dem Dashboard.
export async function POST(req: NextRequest) {
  const { apiKey, deviceId } = (await req.json().catch(() => null)) ?? {}
  if (typeof apiKey === 'string' && apiKey.startsWith('ft_') && typeof deviceId === 'string') {
    await prisma.apiKey.deleteMany({ where: { key: apiKey, kind: 'device', deviceId } })
  }
  return NextResponse.json({ ok: true })
}
