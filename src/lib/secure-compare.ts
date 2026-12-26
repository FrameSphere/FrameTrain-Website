import { createHash, timingSafeEqual } from 'crypto'

/**
 * Vergleicht ein übermitteltes Geheimnis zeitkonstant mit dem erwarteten Wert.
 * Beide Seiten werden vorher gehasht, damit weder Inhalt noch Länge über die
 * Laufzeit erraten werden können. Fehlt das erwartete Geheimnis (Env-Var nicht
 * gesetzt), ist das Ergebnis immer false – nie "offen".
 */
export function secretEquals(provided: string | null | undefined, expected: string | null | undefined): boolean {
  if (!expected || !provided) return false
  const a = createHash('sha256').update(provided).digest()
  const b = createHash('sha256').update(expected).digest()
  return timingSafeEqual(a, b)
}

/** Prüft `Authorization: Bearer <secret>` zeitkonstant. */
export function bearerEquals(authorization: string | null, expected: string | null | undefined): boolean {
  if (!authorization?.startsWith('Bearer ')) return false
  return secretEquals(authorization.slice(7), expected)
}
