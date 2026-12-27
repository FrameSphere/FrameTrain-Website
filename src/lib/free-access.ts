interface AccessFields {
  promoAccessUntil: Date | null
  stripeSubscriptionId: string | null
  lifetimeAccess: boolean
}

/**
 * Wann der kostenlose Zugang (Testphase oder Gratismonate ohne Abo) endet.
 * null, wenn danach nichts wegfällt: laufendes Abo oder dauerhafter Zugang.
 */
export function freeAccessUntil(user: AccessFields): string | null {
  if (user.stripeSubscriptionId || user.lifetimeAccess) return null
  return user.promoAccessUntil?.toISOString() ?? null
}
