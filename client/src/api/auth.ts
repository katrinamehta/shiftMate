import { apiFetch } from './client'
import type { AccessRole, JobRole } from './roles'

export interface AuthUser {
  staffId: number
  name: string
  email: string
  accessRole: AccessRole
  jobRole: JobRole
}

export function login(email: string, password: string): Promise<AuthUser> {
  return apiFetch<AuthUser>('/api/auth/login', {
    method: 'POST',
    body: { email, password },
  })
}

export function logout(): Promise<void> {
  return apiFetch<void>('/api/auth/logout', { method: 'POST' })
}

// The server always returns 200 here, with a null body when signed out — a
// signed-out visit is the common case, not an error. apiFetch still throws
// for a real failure (non-2xx, or a network error), so callers can tell
// "signed out" apart from "couldn't check".
export function getCurrentUser(): Promise<AuthUser | null> {
  return apiFetch<AuthUser | null>('/api/auth/me')
}
