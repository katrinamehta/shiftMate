import fs from 'node:fs'
import type { APIRequestContext } from '@playwright/test'
import { createStaff, withSignedInContext } from './tests/helpers/api'
import {
  ADMIN,
  AUTH_DIR,
  PERSONAS,
  storageStateFor,
  userFileFor,
  type Credentials,
  type Persona,
  type SavedSession,
} from './tests/helpers/auth'
import { removeFromAuthRole, resetLockout, setStaffActive } from './tests/helpers/db'

async function saveSession(credentials: Credentials, session: SavedSession) {
  await withSignedInContext(credentials, async (ctx, user) => {
    await ctx.storageState({ path: storageStateFor(session) })
    fs.writeFileSync(userFileFor(session), JSON.stringify(user))
  })
}

// Idempotent: a prior local run may have already created this account, since
// the test DB's data persists across `npm test` runs unless the db-test
// container/volume is reset. A 409 here just means it already exists.
async function ensurePersona(adminCtx: APIRequestContext, persona: Persona) {
  const response = await createStaff(adminCtx, persona)
  if (!response.ok() && response.status() !== 409) {
    throw new Error(
      `Global setup could not create e2e persona ${persona.email}: ${response.status()} ${await response.text()}`,
    )
  }
}

// Authenticates the seeded Admin and the saved-session personas once, up
// front, and saves each session's storageState (cookie) plus the raw login
// response (for seeding sessionStorage — see helpers/ui.ts). The login
// endpoint's rate limiter only applies in Production (server/Program.cs), so
// there's no hard cap here, but specs should still reuse these saved sessions
// instead of driving the login form — it keeps the suite fast and avoids
// coupling every spec to real Identity sign-in.
//
// Also creates every dedicated e2e persona (helpers/auth.ts PERSONAS) and
// resets its mutable account state, so specs that lock out, deactivate, or
// re-role an account start from the same place on every run.
export default async function globalSetup() {
  fs.mkdirSync(AUTH_DIR, { recursive: true })

  await withSignedInContext(ADMIN, async (adminCtx) => {
    for (const persona of Object.values(PERSONAS)) {
      await ensurePersona(adminCtx, persona)
    }
  })

  for (const persona of Object.values(PERSONAS)) {
    await resetLockout(persona.email)
    await setStaffActive(persona.email, persona !== PERSONAS.deactivated)
    // Only the seeded account is ever an Admin; undo any grant left behind by
    // an interrupted session-revocation.spec.ts run.
    await removeFromAuthRole(persona.email, 'Admin')
  }

  await saveSession(ADMIN, 'admin')
  await saveSession(PERSONAS.employee, 'employee')
  await saveSession(PERSONAS.managerEmployee, 'manager-employee')
}
