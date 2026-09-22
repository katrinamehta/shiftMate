import { createContext } from 'react'

export interface AuthUser {
  email: string
  staffName: string
  roles: string[]
}

export interface AuthContextValue {
  user: AuthUser | null
  login: (email: string, password: string) => Promise<void>
  logout: () => Promise<void>
}

export const AuthContext = createContext<AuthContextValue | null>(null)
