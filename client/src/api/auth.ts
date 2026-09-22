import { apiRequest } from './client'
import type { AuthUser } from '../auth/AuthContext'

export function login(email: string, password: string): Promise<AuthUser> {
  return apiRequest<AuthUser>('/api/auth/login', {
    method: 'POST',
    data: { email, password },
  })
}

export function logout(): Promise<void> {
  return apiRequest<void>('/api/auth/logout', { method: 'POST' })
}
