import { createContext } from 'react'
import type { AuthUser } from '../api/auth'

export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated' | 'error'

export interface AuthContextValue {
  status: AuthStatus
  user: AuthUser | null
  // Set when session restoration (the startup /me check) fails for a reason
  // other than "not logged in" — e.g. the server is unreachable.
  initError: string | null
  login: (email: string, password: string) => Promise<void>
  logout: () => Promise<void>
}

export const AuthContext = createContext<AuthContextValue | null>(null)
