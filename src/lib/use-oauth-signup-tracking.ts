'use client'

import { useEffect } from 'react'
import { useSearchParams } from 'next/navigation'
import { trackSignUp } from '@/lib/analytics'

/**
 * OAuth-Neuregistrierungen landen mit ?signup=google|github|framesphere auf
 * der Zielseite (gesetzt im Callback, nur bei neu angelegtem Konto). Das
 * sign_up-Event feuert dort genau einmal je Sitzung und nur für angemeldete
 * Nutzer – sonst ließen sich die Zahlen über die URL aufblähen.
 */
export function useOAuthSignupTracking(ready: boolean) {
  const method = useSearchParams().get('signup')
  useEffect(() => {
    if (!ready || !method) return
    const key = `ft_signup_tracked_${method}`
    try {
      if (window.sessionStorage.getItem(key)) return
      window.sessionStorage.setItem(key, '1')
    } catch {
      // kein Storage → einmal feuern ist besser als gar nicht
    }
    trackSignUp(method)
  }, [ready, method])
}
