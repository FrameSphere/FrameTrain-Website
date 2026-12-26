// Rate-Limiter (Fixed Window) mit zentralem Zähler in Postgres.
//
// Auf Vercel laufen mehrere Server-Instanzen parallel; ein reiner
// In-Memory-Zähler würde pro Instanz getrennt zählen und ließe sich durch
// verteilte Anfragen umgehen. Deshalb zählt die Tabelle `rate_limits` für alle
// Instanzen gemeinsam – atomar mit einem einzigen Upsert pro Prüfung.
//
// Datenschutz: Gespeichert wird nur der SHA-256-Hash des Schlüssels (der
// E-Mails, IPs oder User-IDs enthalten kann), dazu Zähler und Fensterende.
//
// Ist die DB nicht erreichbar, greift der In-Memory-Zähler als Rückfallebene –
// der Schutz wird dann schwächer, fällt aber nie ganz weg und blockiert auch
// keine legitimen Anfragen.

import { createHash } from 'crypto'
import { prisma } from '@/lib/prisma'

export interface RateLimitResult {
  ok: boolean
  retryAfterSeconds: number
}

// ── In-Memory-Rückfallebene ────────────────────────────────────────────────

type Bucket = { count: number; resetAt: number }

const buckets = new Map<string, Bucket>()
const MAX_BUCKETS = 10_000

function cleanupMemory(now: number) {
  if (buckets.size < MAX_BUCKETS) return
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key)
  }
}

/** Zählt nur im Speicher dieser Instanz (Rückfallebene, auch für Tests). */
export function rateLimitMemory(key: string, limit: number, windowMs: number): RateLimitResult {
  const now = Date.now()
  cleanupMemory(now)

  const bucket = buckets.get(key)
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs })
    return { ok: true, retryAfterSeconds: 0 }
  }

  bucket.count++
  if (bucket.count > limit) {
    return { ok: false, retryAfterSeconds: Math.ceil((bucket.resetAt - now) / 1000) }
  }
  return { ok: true, retryAfterSeconds: 0 }
}

// ── Zentraler Zähler ───────────────────────────────────────────────────────

/** Ab und zu abgelaufene Zeilen löschen, damit die Tabelle klein bleibt. */
const CLEANUP_PROBABILITY = 0.01

function hashKey(key: string): string {
  return createHash('sha256').update(key).digest('hex')
}

/**
 * Zählt einen Versuch für `key` und prüft, ob das Limit im Zeitfenster
 * überschritten wurde – gemeinsam über alle Server-Instanzen.
 *
 * @param key      Eindeutiger Schlüssel, z. B. `promo:user:<userId>`
 * @param limit    Max. Versuche pro Fenster
 * @param windowMs Fensterlänge in Millisekunden
 */
export async function rateLimit(key: string, limit: number, windowMs: number): Promise<RateLimitResult> {
  try {
    const windowSeconds = Math.max(1, Math.ceil(windowMs / 1000))
    // Neues Fenster, wenn keins existiert oder das alte abgelaufen ist,
    // sonst hochzählen. Ein Statement = atomar, auch bei parallelen Anfragen.
    const rows = await prisma.$queryRaw<{ count: number; retry_after: number }[]>`
      INSERT INTO "rate_limits" ("key", "count", "reset_at")
      VALUES (${hashKey(key)}, 1, now() + make_interval(secs => ${windowSeconds}))
      ON CONFLICT ("key") DO UPDATE SET
        "count"    = CASE WHEN "rate_limits"."reset_at" <= now() THEN 1 ELSE "rate_limits"."count" + 1 END,
        "reset_at" = CASE WHEN "rate_limits"."reset_at" <= now() THEN EXCLUDED."reset_at" ELSE "rate_limits"."reset_at" END
      RETURNING "count",
        GREATEST(0, CEIL(EXTRACT(EPOCH FROM ("reset_at" - now()))))::int AS retry_after
    `
    const row = rows[0]

    if (Math.random() < CLEANUP_PROBABILITY) {
      prisma.$executeRaw`DELETE FROM "rate_limits" WHERE "reset_at" < now() - interval '1 hour'`.catch(() => {})
    }

    if (!row) return rateLimitMemory(key, limit, windowMs)
    if (row.count > limit) return { ok: false, retryAfterSeconds: Math.max(1, row.retry_after) }
    return { ok: true, retryAfterSeconds: 0 }
  } catch (err) {
    console.error('[rate-limit] DB nicht erreichbar, nutze In-Memory-Zähler:', err instanceof Error ? err.message : err)
    return rateLimitMemory(key, limit, windowMs)
  }
}

/** Client-IP aus Proxy-Headern ermitteln (best effort, nur fürs Rate-Limiting) */
export function getClientIp(headers: Headers): string {
  // Auf Vercel setzt die Plattform diese Header selbst (vom Client gesendete
  // Werte werden überschrieben); x-real-ip ist der direkte Client.
  const real = headers.get('x-real-ip')
  if (real) return real.trim()
  const forwarded = headers.get('x-forwarded-for')
  if (forwarded) return forwarded.split(',')[0].trim()
  return 'unknown'
}
