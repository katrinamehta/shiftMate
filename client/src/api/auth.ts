import { apiRequest } from './client'
import type { AuthUser } from '../auth/AuthContext'

export function login(email: string, password: string): Promise<AuthUser> {
  // A 401 here means wrong credentials, not a lost session.
  return apiRequest<AuthUser>(
    '/api/auth/login',
    { method: 'POST', data: { email, password } },
    { ignoreUnauthorized: true },
  )
}

export function logout(): Promise<void> {
  return apiRequest<void>('/api/auth/logout', { method: 'POST' })
}

export function me(signal?: AbortSignal): Promise<AuthUser> {
  return apiRequest<AuthUser>('/api/auth/me', { signal })
}
