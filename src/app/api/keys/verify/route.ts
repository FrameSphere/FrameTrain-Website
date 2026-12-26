import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { rateLimit, getClientIp } from '@/lib/rate-limit'

// Force dynamic rendering
export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  // Schlüssel-Raten verhindern: pro IP begrenzen
  const limit = await rateLimit(`keys-verify:${getClientIp(req.headers)}`, 30, 10 * 60 * 1000)
  if (!limit.ok) {
    return NextResponse.json(
      { error: 'Zu viele Anfragen', valid: false },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds) } }
    )
  }

  try {
    const body = await req.json()
    const { key } = body

    if (!key) {
      return NextResponse.json(
        { error: 'API-Key ist erforderlich', valid: false },
        { status: 400 }
      )
    }

    // Grundlegende Format-Prüfung
    if (typeof key !== 'string' || !key.startsWith('ft_') || key.length < 24) {
      return NextResponse.json(
        { error: 'Ungültiges Key-Format', valid: false },
        { status: 400 }
      )
    }

    // Direkter Lookup (Keys werden als Plaintext gespeichert)
    const apiKey = await prisma.apiKey.findUnique({
      where: { key },
      include: {
        user: {
          select: {
            id: true,
            email: true,
          },
        },
      },
    })

    if (!apiKey || !apiKey.isActive) {
      return NextResponse.json(
        { error: 'Ungültiger oder abgelaufener Key', valid: false },
        { status: 401 }
      )
    }

    // Update last used timestamp
    await prisma.apiKey.update({
      where: { id: apiKey.id },
      data: { lastUsedAt: new Date() },
    })

    return NextResponse.json({
      valid: true,
      message: 'Key ist gültig',
      user: apiKey.user,
    })
  } catch (error) {
    console.error('Verify key error:', error)
    return NextResponse.json(
      { error: 'Ein Fehler ist aufgetreten', valid: false },
      { status: 500 }
    )
  }
}
