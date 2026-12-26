/**
 * Stripe nimmt `trial_end` im Checkout nur an, wenn der Zeitpunkt mindestens
 * 48 Stunden in der Zukunft liegt – sonst schlägt die ganze Session fehl.
 */
const STRIPE_MIN_LEAD_SEC = 48 * 60 * 60
// Puffer für Uhrabweichungen und die Laufzeit der Anfrage
const BUFFER_SEC = 60 * 60

/**
 * Passt das Ende der Gratiszeit an die Stripe-Regel an.
 *
 * Bleiben weniger als 48 Stunden, wird leicht aufgerundet statt verworfen:
 * Der Kunde zahlt dann höchstens zwei Tage später, nie früher als zugesagt.
 */
export function stripeTrialEnd(trialEnd: number | undefined, nowMs = Date.now()): number | undefined {
  if (!trialEnd) return undefined
  const now = Math.floor(nowMs / 1000)
  if (trialEnd <= now) return undefined
  return Math.max(trialEnd, now + STRIPE_MIN_LEAD_SEC + BUFFER_SEC)
}
