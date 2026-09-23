import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { AuthContext, type AuthUser } from './AuthContext'
import * as authApi from '../api/auth'
import { setUnauthorizedHandler } from '../api/client'

const STORAGE_KEY = 'shiftmate.auth.user'

function readCachedUser(): AuthUser | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY)
    return raw ? (JSON.parse(raw) as AuthUser) : null
  } catch {
    return null
  }
}

function cacheUser(user: AuthUser) {
  sessionStorage.setItem(STORAGE_KEY, JSON.stringify(user))
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(readCachedUser)

  const clearSession = useCallback(() => {
    setUser(null)
    sessionStorage.removeItem(STORAGE_KEY)
  }, [])

  // Any API call rejected with 401 means the server no longer accepts this
  // session, so stop rendering the app as signed in (RequireAuth then sends
  // the user to /login).
  useEffect(() => {
    setUnauthorizedHandler(clearSession)
    return () => setUnauthorizedHandler(null)
  }, [clearSession])

  // The cached user renders the app immediately, without waiting on the
  // network. Confirm it in the background, once per page load: a session
  // revoked elsewhere (e.g. the staff member was deactivated) comes back 401
  // and is cleared by the handler above, even on pages that make no other API
  // calls. A successful answer also refreshes the cache, e.g. after a role or
  // name change.
  useEffect(() => {
    if (!readCachedUser()) return
    const controller = new AbortController()
    authApi
      .me(controller.signal)
      .then((freshUser) => {
        // Signed out while this was in flight — don't sign back in.
        if (!readCachedUser()) return
        setUser(freshUser)
        cacheUser(freshUser)
      })
      .catch(() => {
        // 401 is handled above. For network or server errors, keep the cached
        // user rather than signing someone out over a blip.
      })
    return () => controller.abort()
  }, [])

  const login = useCallback(async (email: string, password: string) => {
    const authUser = await authApi.login(email, password)
    setUser(authUser)
    cacheUser(authUser)
  }, [])

  const logout = useCallback(async () => {
    try {
      await authApi.logout()
    } catch {
      // Best effort — the server-side session may already be gone.
    }
    clearSession()
  }, [clearSession])

  const value = useMemo(() => ({ user, login, logout }), [user, login, logout])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
