import fs from 'node:fs'
import path from 'node:path'

// Test accounts and the saved sessions global-setup.ts writes for them.
// Request-level helpers live in api.ts, page-level ones in ui.ts.

export const AUTH_DIR = path.join(__dirname, '..', '..', '.auth')

export const AUTH_COOKIE = 'ShiftMate.Auth'
export const SESSION_KEY = 'shiftmate.auth.user'
export const INVALID_CREDENTIALS = 'Invalid credentials.'

export interface AuthUser {
  email: string
  staffName: string
  roles: string[]
}

export interface Credentials {
  email: string
  password: string
}

export interface Persona extends Credentials {
  name: string
  // StaffRole job title — descriptive only, never grants Admin access.
  staffRole: 'Server' | 'Cook' | 'Manager'
}

export const ADMIN: Credentials = { email: 'manager@shiftmate.com', password: 'Admin123!' }

// No such account: fails AuthService's `user is null` check before
// CheckPasswordSignInAsync ever runs, so it can't trip Identity's lockout for
// any real account the way a wrong password would.
export const UNKNOWN_USER: Credentials = { email: 'nobody@shiftmate.com', password: 'whatever123' }

// Dedicated e2e-only accounts, created by global-setup.ts via POST /api/staff
// (always Auth Role Employee) and reset to a known state at the start of every
// run, since the test DB persists across `npm test` runs. Each one exists so a
// spec that mutates account state (lockout, deactivation, security stamp, role)
// never interferes with another spec's session. Names must be unique: the
// server uses Staff.Name as the Identity UserName.
export const PERSONAS = {
  // Shared read-only Employee session (saved session: employee).
  employee: { email: 'e2e.employee@shiftmate.com', password: 'Password123!', name: 'E2E Employee', staffRole: 'Server' },
  // Manager job title but Employee Auth Role (saved session: manager-employee).
  managerEmployee: {
    email: 'e2e.manager-employee@shiftmate.com',
    password: 'Password123!',
    name: 'E2E Manager Employee',
    staffRole: 'Manager',
  },
  // Set IsActive = false by global setup; must never be able to sign in.
  deactivated: { email: 'e2e.deactivated@shiftmate.com', password: 'Password123!', name: 'E2E Deactivated', staffRole: 'Cook' },
  // Takes a few deliberate wrong-password attempts per run, well under the
  // lockout threshold (lockout reset each run anyway).
  wrongPassword: {
    email: 'e2e.wrong-password@shiftmate.com',
    password: 'Password123!',
    name: 'E2E Wrong Password',
    staffRole: 'Server',
  },
  // Deliberately locked out by login-api.spec.ts (lockout reset each run).
  lockout: { email: 'e2e.lockout@shiftmate.com', password: 'Password123!', name: 'E2E Lockout', staffRole: 'Server' },
  // Racks up failures around a success in login-api.spec.ts; kept separate from
  // wrongPassword so parallel failures can't tip it into lockout.
  counterReset: {
    email: 'e2e.counter-reset@shiftmate.com',
    password: 'Password123!',
    name: 'E2E Counter Reset',
    staffRole: 'Server',
  },
  // Signs in and out repeatedly in logout.spec.ts.
  lifecycle: { email: 'e2e.lifecycle@shiftmate.com', password: 'Password123!', name: 'E2E Lifecycle', staffRole: 'Cook' },
  // Has its SecurityStamp bumped mid-session by session-revocation.spec.ts.
  revocation: { email: 'e2e.revocation@shiftmate.com', password: 'Password123!', name: 'E2E Revocation', staffRole: 'Server' },
  // Deactivated mid-session by session-revocation.spec.ts (reactivated each run).
  deactivation: {
    email: 'e2e.deactivation@shiftmate.com',
    password: 'Password123!',
    name: 'E2E Deactivation',
    staffRole: 'Server',
  },
  // Set IsActive = false directly in the DB mid-session by session-revocation.spec.ts,
  // with no stamp rotation (reactivated each run).
  inactiveFlag: {
    email: 'e2e.inactive-flag@shiftmate.com',
    password: 'Password123!',
    name: 'E2E Inactive Flag',
    staffRole: 'Cook',
  },
  // Granted/revoked the Admin Auth Role mid-session by session-revocation.spec.ts.
  roleChange: { email: 'e2e.role-change@shiftmate.com', password: 'Password123!', name: 'E2E Role Change', staffRole: 'Manager' },
} as const satisfies Record<string, Persona>

// A throwaway account with a unique name and email, for specs that create,
// edit or deactivate staff and must never touch a shared persona. Not created
// by global setup — the spec creates it (UI or api.ts createStaff) itself.
export function uniquePersona(label: string, staffRole: Persona['staffRole'] = 'Server'): Persona {
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`
  return {
    email: `e2e.${label}.${id}@shiftmate.com`,
    password: 'Password123!',
    name: `E2E ${label} ${id}`,
    staffRole,
  }
}

// What the login endpoint returns for a persona (every persona is an Employee).
export function authUserFor(persona: Persona): AuthUser {
  return { email: persona.email, staffName: persona.name, roles: ['Employee'] }
}

export type SavedSession = 'admin' | 'employee' | 'manager-employee'

// The session cookie, for `test.use({ storageState: storageStateFor(...) })`.
export function storageStateFor(session: SavedSession) {
  return path.join(AUTH_DIR, `${session}.json`)
}

// The raw login response, for seeding sessionStorage (see ui.ts seedSession).
export function userFileFor(session: SavedSession) {
  return path.join(AUTH_DIR, `${session}-user.json`)
}

export function loadUser(session: SavedSession): AuthUser {
  return JSON.parse(fs.readFileSync(userFileFor(session), 'utf-8')) as AuthUser
}
