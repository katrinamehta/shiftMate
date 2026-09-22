import { useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import * as authApi from '../api/auth'
import type { AuthUser } from '../api/auth'
import { ApiError } from '../api/client'
import { AuthContext, type AuthStatus } from './AuthContext'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading')
  const [user, setUser] = useState<AuthUser | null>(null)
  const [initError, setInitError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false

    authApi
      .getCurrentUser()
      .then((currentUser) => {
        if (cancelled) return
        setUser(currentUser)
        setStatus(currentUser ? 'authenticated' : 'unauthenticated')
      })
      .catch((err: unknown) => {
        if (cancelled) return
        // getCurrentUser() only rejects on a real failure (non-2xx or a
        // network error) — a signed-out visit resolves with `null` above, so
        // don't treat this the same as a normal signed-out state.
        setInitError(err instanceof ApiError ? err.message : 'Could not reach the server.')
        setStatus('error')
      })

    return () => {
      cancelled = true
    }
  }, [])

  const value = useMemo(
    () => ({
      status,
      user,
      initError,
      async login(email: string, password: string) {
        const loggedInUser = await authApi.login(email, password)
        setUser(loggedInUser)
        setInitError(null)
        setStatus('authenticated')
      },
      async logout() {
        try {
          await authApi.logout()
        } catch (err) {
          if (err instanceof ApiError && err.status === 401) {
            // Server already considers us signed out — fall through and
            // clear local state to match.
          } else {
            // Network or server error: keep the user signed in locally and
            // let the caller surface the error, rather than silently
            // dropping a session the server may still consider active.
            throw err
          }
        }
        setUser(null)
        setStatus('unauthenticated')
      },
    }),
    [status, user, initError],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
