import { Client } from 'pg'

// Same database the Playwright `webServer` points the API at (playwright.config.ts)
// and `npm run migrate:test` migrates — the isolated db-test container.
const TEST_DB_CONNECTION = {
  host: 'localhost',
  port: 5434,
  database: 'shiftmate_test',
  user: 'shiftmate',
  password: 'shiftmate_dev',
}

// Direct test-DB access, for account states the API can't produce: there's no
// reactivate or role-management endpoint, and lockout has to be reset between
// runs because the test DB persists. (Deactivation has a real endpoint — use
// api.ts deactivateStaff to test it.) Only ever
// touch the dedicated e2e persona accounts from helpers/auth.ts through these —
// never the seeded Admin, which every other spec's saved session depends on.
async function withDb<T>(fn: (client: Client) => Promise<T>): Promise<T> {
  const client = new Client(TEST_DB_CONNECTION)
  await client.connect()
  try {
    return await fn(client)
  } finally {
    await client.end()
  }
}

// Runs `sql` with the normalized email as $1 (then `params` as $2...) and
// returns the number of rows affected.
async function execForEmail(sql: string, email: string, ...params: unknown[]) {
  return withDb(async (client) => (await client.query(sql, [email.toUpperCase(), ...params])).rowCount ?? 0)
}

export async function setStaffActive(email: string, isActive: boolean) {
  const affected = await execForEmail(
    `UPDATE "Staff" SET "IsActive" = $2
     WHERE "IdentityUserId" = (SELECT "Id" FROM "AspNetUsers" WHERE "NormalizedEmail" = $1)`,
    email,
    isActive,
  )
  if (affected !== 1) throw new Error(`setStaffActive: no Staff row for ${email}`)
}

export async function resetLockout(email: string) {
  await execForEmail(
    `UPDATE "AspNetUsers" SET "AccessFailedCount" = 0, "LockoutEnd" = NULL WHERE "NormalizedEmail" = $1`,
    email,
  )
}

// Part of what deactivation does (UserManager.UpdateSecurityStampAsync):
// any cookie issued before this is rejected once SecurityStampValidator next
// re-validates it (ValidationInterval = 30s in server/Program.cs).
export async function bumpSecurityStamp(email: string) {
  await execForEmail(
    `UPDATE "AspNetUsers" SET "SecurityStamp" = upper(replace(gen_random_uuid()::text, '-', ''))
     WHERE "NormalizedEmail" = $1`,
    email,
  )
}

export async function addToAuthRole(email: string, role: 'Admin' | 'Employee') {
  await execForEmail(
    `INSERT INTO "AspNetUserRoles" ("UserId", "RoleId")
     SELECT u."Id", r."Id" FROM "AspNetUsers" u, "AspNetRoles" r
     WHERE u."NormalizedEmail" = $1 AND r."NormalizedName" = upper($2)
     ON CONFLICT DO NOTHING`,
    email,
    role,
  )
}

export async function removeFromAuthRole(email: string, role: 'Admin' | 'Employee') {
  await execForEmail(
    `DELETE FROM "AspNetUserRoles"
     WHERE "UserId" = (SELECT "Id" FROM "AspNetUsers" WHERE "NormalizedEmail" = $1)
       AND "RoleId" = (SELECT "Id" FROM "AspNetRoles" WHERE "NormalizedName" = upper($2))`,
    email,
    role,
  )
}
