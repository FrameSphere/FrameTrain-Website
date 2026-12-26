import { prisma } from '@/lib/prisma'

/**
 * Frueher gemeldete Fortschrittswerte eines Trainings, aus den gespeicherten
 * Antworten von training_status (Aufbewahrung siehe cleanup.ts).
 *
 * Die Karte im Chat verliert ihre Punkte, sobald der Nutzer den Chat verlaesst.
 * Damit die Kurve danach nicht mitten im Lauf neu beginnt, liefert der Server sie
 * hieraus mit. Nur ein Eintrag je Schritt und nur die Messwerte, nie die Logzeilen.
 */
export async function storedTrainingProgress(userId: string, trainingId: string): Promise<unknown[]> {
  const rows = await prisma.$queryRaw<{ progress: unknown }[]>`
    SELECT DISTINCT ON ((result #>> '{structuredContent,job,progress,step}'))
      result #> '{structuredContent,job,progress}' AS progress
    FROM mcp_jobs
    WHERE user_id = ${userId}
      AND status = 'done'
      AND tool = 'training_status'
      AND result #>> '{structuredContent,job,id}' = ${trainingId}
    ORDER BY (result #>> '{structuredContent,job,progress,step}'), created_at DESC
    LIMIT 5000`
  return rows.map((r) => r.progress)
}
