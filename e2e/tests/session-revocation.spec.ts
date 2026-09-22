import { test, expect } from '@playwright/test'
import { probeAdminApi, probeMe, withSignedInContext } from './helpers/api'
import { PERSONAS } from './helpers/auth'
import { addToAuthRole, bumpSecurityStamp, removeFromAuthRole, setStaffActive } from './helpers/db'

// What happens to an already-issued session when the account changes under
// it. The cookie carries a claims snapshot; SecurityStampValidator re-checks it
// against the DB once it's older than ValidationInterval (30s, Program.cs),
// rejecting it if the SecurityStamp changed and otherwise refreshing its role
// claims. So each of these can take ~30s to observe — they poll with a margin.
//
// There's no deactivate or role-management endpoint yet (Phase 4), so account
// changes are made directly in the test DB (helpers/db.ts). Each test uses its
// own persona and a fresh API sign-in, so revoking it can't affect any other
// spec, and every test restores its persona on the way out.

const REVALIDATION = { timeout: 50_000, intervals: [1_000, 2_000, 5_000] }

test.describe('Session revocation', () => {
  // Up to two ~30s revalidation windows per test, plus margin.
  test.describe.configure({ timeout: 150_000 })

  test('a security stamp change invalidates an existing session within the validation interval', async () => {
    const persona = PERSONAS.revocation

    await withSignedInContext(persona, async (ctx) => {
      expect(await probeMe(ctx)).toBe(200)

      // What Phase 4's deactivation is planned to do (UpdateSecurityStampAsync).
      await bumpSecurityStamp(persona.email)

      await expect.poll(() => probeMe(ctx), REVALIDATION).toBe(401)
    })

    // The account itself is fine — a new sign-in gets the new stamp.
    await withSignedInContext(persona, async (ctx) => {
      expect(await probeMe(ctx)).toBe(200)
    })
  })

  test('granting and revoking the Admin role takes effect on an existing session', async () => {
    const persona = PERSONAS.roleChange
    await removeFromAuthRole(persona.email, 'Admin')
    try {
      await withSignedInContext(persona, async (ctx) => {
        expect(await probeAdminApi(ctx)).toBe(403)

        await addToAuthRole(persona.email, 'Admin')
        await expect.poll(() => probeAdminApi(ctx), REVALIDATION).toBe(400)

        await removeFromAuthRole(persona.email, 'Admin')
        await expect.poll(() => probeAdminApi(ctx), REVALIDATION).toBe(403)
        // Demotion refreshes the claims but keeps the session itself.
        expect(await probeMe(ctx)).toBe(200)
      })
    } finally {
      await removeFromAuthRole(persona.email, 'Admin')
    }
  })

  // SUSPECTED BUG: implementation-plan.md Phase 3 marks "Ensure a deactivated
  // employee can't sign in or use an existing session" as done, but only the
  // sign-in half is enforced (AuthService.LoginAsync checks Staff.IsActive).
  // Nothing checks IsActive for an existing cookie — GetCurrentUserAsync (/me)
  // doesn't, and there's no authorization policy/handler that does — so a
  // session issued before deactivation stays fully usable for up to 8h. The
  // Phase 4 plan relies solely on bumping the SecurityStamp at deactivation
  // time, which would cover this path only if every deactivation goes through
  // that code; a direct IsActive check would be defense in depth.
  test.fixme('deactivating a staff member rejects their existing session', async () => {
    const persona = PERSONAS.deactivation
    await setStaffActive(persona.email, true)
    try {
      await withSignedInContext(persona, async (ctx) => {
        expect(await probeMe(ctx)).toBe(200)

        await setStaffActive(persona.email, false)

        await expect.poll(() => probeMe(ctx), REVALIDATION).toBe(401)
      })
    } finally {
      await setStaffActive(persona.email, true)
    }
  })
})
