'use client'

import { pendingVerificationHref } from '@/lib/post-login'
import { createContext, useContext, useEffect, useState, ReactNode } from 'react'
import { useRouter, usePathname } from '@/i18n/navigation'

interface User {
  id: string
  email: string
  communityName?: string
  emailVerified?: boolean
  hasPaid?: boolean
  termsUpdateRequired?: boolean
}

interface AuthContextType {
  user: User | null
  loading: boolean
  login: (email: string, password: string, acceptedTerms: boolean, next?: string | null) => Promise<void>
  logout: () => Promise<void>
  isAuthenticated: boolean
  refreshUser: () => Promise<void>
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const router = useRouter()
  const pathname = usePathname()

  // Check auth status on mount
  useEffect(() => {
    checkAuth()
  }, [])

  const checkAuth = async () => {
    try {
      const res = await fetch('/api/auth/me', {
        credentials: 'include',
      })

      if (res.ok) {
        const data = await res.json()
        setUser(data.user)
      } else {
        setUser(null)
      }
    } catch (error) {
      console.error('Auth check failed:', error)
      setUser(null)
    } finally {
      setLoading(false)
    }
  }

  const login = async (email: string, password: string, acceptedTerms: boolean, next?: string | null) => {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ email, password, acceptedTerms }),
    })

    if (!res.ok) {
      const data = await res.json()
      throw new Error(data.error || 'Login fehlgeschlagen')
    }

    const data = await res.json()
    setUser(data.user)
    // Ohne bestätigte E-Mail geht es nicht ins Dashboard oder zur Kauf-Seite,
    // sondern auf die Warteseite, die die Bestätigung abwartet.
    // `next` (bereits per safeNextPath geprüft) z. B. für die OAuth-Zustimmung der KI-Verbindungen.
    router.push(data.user?.emailVerified === false ? pendingVerificationHref(next) : next || '/dashboard')
  }

  const logout = async () => {
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'include',
      })
    } catch (error) {
      console.error('Logout failed:', error)
    } finally {
      setUser(null)
      router.push('/')
    }
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        logout,
        isAuthenticated: !!user,
        refreshUser: checkAuth,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}
