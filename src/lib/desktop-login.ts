import crypto from 'crypto'
import type { Prisma } from '@prisma/client'
import { generateApiKey } from '@/lib/api-key'
import { cleanDeviceName, teamHasAccess } from '@/lib/team'

// Browser-Login der Desktop-App. Vertrag: docs/desktop-login-contract.md

// 45 Minuten: Wer sein Konto erst jetzt anlegt, muss dazwischen noch die Bestätigungsmail öffnen
export const LOGIN_TTL_SECONDS = 45 * 60
export const POLL_SECONDS = 3

const OS_VALUES = ['mac', 'windows', 'linux'] as const
export type DeviceOS = (typeof OS_VALUES)[number]

export interface DeviceInfo {
  deviceId: string
  deviceName: string
  os: DeviceOS
  appVersion: string
}

/** Angaben der App prüfen; null = unbrauchbar. */
export function parseDevice(body: unknown): DeviceInfo | null {
  const b = (body ?? {}) as Record<string, unknown>
  if (typeof b.deviceId !== 'string' || !/^[\w.:-]{8,100}$/.test(b.deviceId)) return null
  if (!OS_VALUES.includes(b.os as DeviceOS)) return null
  if (typeof b.appVersion !== 'string' || !/^[\w.+-]{1,40}$/.test(b.appVersion)) return null
  return { deviceId: b.deviceId, deviceName: cleanDeviceName(b.deviceName), os: b.os as DeviceOS, appVersion: b.appVersion }
}

// Ohne Vokale (keine zufälligen Wörter) und ohne leicht verwechselbare Zeichen
const CODE_ALPHABET = 'BCDFGHJKLMNPQRSTVWXZ'

export function generateUserCode(): string {
  const chars = Array.from({ length: 8 }, () => CODE_ALPHABET[crypto.randomInt(CODE_ALPHABET.length)]).join('')
  return `${chars.slice(0, 4)}-${chars.slice(4)}`
}

/** Eingetippte Codes vereinheitlichen („bcdf ghjk" → „BCDF-GHJK"); null = kein Code. */
export function normalizeUserCode(raw: unknown): string | null {
  if (typeof raw !== 'string' || raw.length > 40) return null
  const s = raw.toUpperCase().replace(/[\s-]/g, '')
  if (s.length !== 8 || Array.from(s).some((c) => !CODE_ALPHABET.includes(c))) return null
  return `${s.slice(0, 4)}-${s.slice(4)}`
}

/** Zugang des Kontos: eigenes Abo/Test oder als Team-Inhaber per Rechnung. */
export function accountHasAccess(user: { hasPaid: boolean; ownedTeam?: { accessUntil: Date | null } | null }): boolean {
  return user.ownedTeam ? teamHasAccess(user.hasPaid, user.ownedTeam.accessUntil) : user.hasPaid
}

type Db = Prisma.TransactionClient

/**
 * Schlüssel für genau dieses Gerät. Eine neue Anmeldung ersetzt den alten,
 * ein früher ausgegebener Schlüssel desselben Geräts gilt dann nicht mehr.
 */
export async function issueDeviceKey(db: Db, userId: string, device: DeviceInfo): Promise<string> {
  const key = generateApiKey()
  const now = new Date()
  const data = {
    key,
    kind: 'device',
    deviceName: device.deviceName,
    os: device.os,
    appVersion: device.appVersion,
    isActive: true,
    expiresAt: null,
    createdAt: now,
    lastUsedAt: now,
  }
  await db.apiKey.upsert({
    where: { userId_deviceId: { userId, deviceId: device.deviceId } },
    create: { userId, deviceId: device.deviceId, ...data },
    update: data,
  })
  return key
}

/**
 * Nach Zahlung, Gutschein oder Teststart: Konto-Schlüssel sicherstellen und die
 * beim Ablauf gesperrten Geräte wieder freischalten, damit sich niemand neu
 * anmelden muss. Vom Nutzer getrennte Geräte sind gelöscht und bleiben es.
 */
export async function restoreKeys(db: Db, userId: string): Promise<void> {
  await db.apiKey.updateMany({ where: { userId, kind: 'device', isActive: false }, data: { isActive: true } })
  const existing = await db.apiKey.findFirst({
    where: { userId, kind: 'account', seat: null },
    orderBy: [{ isActive: 'desc' }, { createdAt: 'desc' }],
    select: { id: true, isActive: true },
  })
  // Gesperrten Schlüssel weiterverwenden: ältere Apps bleiben so angemeldet
  if (existing?.isActive) return
  if (existing) await db.apiKey.update({ where: { id: existing.id }, data: { isActive: true } })
  else await db.apiKey.create({ data: { userId, key: generateApiKey(), isActive: true } })
}
