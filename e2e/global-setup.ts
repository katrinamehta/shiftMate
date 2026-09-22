import { request, type APIRequestContext } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'

const API_URL = 'http://localhost:5169'
const AUTH_DIR = path.join(__dirname, '.auth')

const ADMIN_CREDENTIALS = { email: 'manager@shiftmate.com', password: 'Admin123!' }

// A dedicated e2e-only Employee account, distinct from any account created
// manually against the local dev DB — this one lives in the isolated
// shiftmate_test database and is (re)used across `npm test` runs.
const EMPLOYEE_CREDENTIALS = { email: 'e2e.employee@shiftmate.com', password: 'Password123!' }

async function loginAndSave(ctx: APIRequestContext, credentials: { email: string; password: string }, name: string) {
  const response = await ctx.post(`${API_URL}/api/auth/login`, { data: credentials })
  if (!response.ok()) {
    throw new Error(
      `Global setup could not log in as ${credentials.email}: ${response.status()} ${await response.text()}`,
    )
  }

  const user = await response.json()
  await ctx.storageState({ path: path.join(AUTH_DIR, `${name}.json`) })
  fs.writeFileSync(path.join(AUTH_DIR, `${name}-user.json`), JSON.stringify(user))
}

// Authenticates the seeded Admin and a dedicated e2e Employee once, up front,
// and saves each session's storageState (cookie) plus the raw login response
// (for seeding sessionStorage — see helpers/auth.ts). The login endpoint's
// rate limiter (5 req/min) only applies in Production (server/Program.cs), so
// there's no hard cap here, but specs should still reuse these saved sessions
// instead of driving the login form — it keeps the suite fast and avoids
// coupling every spec to real Identity sign-in.
export default async function globalSetup() {
  fs.mkdirSync(AUTH_DIR, { recursive: true })

  const adminCtx = await request.newContext()
  await loginAndSave(adminCtx, ADMIN_CREDENTIALS, 'admin')

  // Idempotent: a prior local run may have already created this account,
  // since the test DB's data persists across `npm test` runs unless the
  // db-test container/volume is reset. A 409 here just means it already exists.
  const createResponse = await adminCtx.post(`${API_URL}/api/staff`, {
    data: {
      email: EMPLOYEE_CREDENTIALS.email,
      password: EMPLOYEE_CREDENTIALS.password,
      name: 'E2E Employee',
      phoneNumber: '555-867-5309',
      role: 'Server',
    },
  })
  if (!createResponse.ok() && createResponse.status() !== 409) {
    throw new Error(
      `Global setup could not create the e2e employee account: ${createResponse.status()} ${await createResponse.text()}`,
    )
  }
  await adminCtx.dispose()

  const employeeCtx = await request.newContext()
  await loginAndSave(employeeCtx, EMPLOYEE_CREDENTIALS, 'employee')
  await employeeCtx.dispose()
}
