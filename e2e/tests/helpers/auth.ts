import fs from 'node:fs'
import path from 'node:path'
import type { Page } from '@playwright/test'

const AUTH_DIR = path.join(__dirname, '..', '..', '.auth')

export interface AuthUser {
  email: string
  staffName: string
  roles: string[]
}

export const adminStorageState = path.join(AUTH_DIR, 'admin.json')
export const employeeStorageState = path.join(AUTH_DIR, 'employee.json')

export function loadUser(name: 'admin' | 'employee'): AuthUser {
  return JSON.parse(fs.readFileSync(path.join(AUTH_DIR, `${name}-user.json`), 'utf-8')) as AuthUser
}

// AuthProvider hydrates `user` only from sessionStorage on mount, never from
// a `/me` call (client/src/auth/AuthProvider.tsx) — so restoring the session
// cookie via `storageState` alone still renders the app as signed out. Call
// this after `test.use({ storageState: ... })` to make a test start already
// authenticated, without driving the login form again.
export async function seedSession(page: Page, user: AuthUser) {
  await page.goto('/login')
  await page.evaluate((u) => sessionStorage.setItem('shiftmate.auth.user', JSON.stringify(u)), user)
}
