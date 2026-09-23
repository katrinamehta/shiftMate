import { test, expect } from '@playwright/test'
import { deactivateStaff, probeAdminApi, probeMe, withApiContext, withSignedInContext } from './helpers/api'
import { PERSONAS, storageStateFor } from './helpers/auth'
import { addToAuthRole, bumpSecurityStamp, removeFromAuthRole, setStaffActive } from './helpers/db'
import { pageHeading, readCachedUser, signInViaApi } from './helpers/ui'

// What happens to an already-issued session when the account changes under
// it. Revocation is immediate: ActiveSessionValidator (server/Services) checks
// the cookie's SecurityStamp and the staff member's IsActive against the DB on
// every request. Role changes are not: the cookie carries a claims snapshot
// that SecurityStampValidator only refreshes once it's older than
// ValidationInterval (30s, Program.cs), so that test polls with a margin.
//
// Deactivation goes through the real endpoint; the other account changes have
// no endpoint, so they're made directly in the test DB (helpers/db.ts). Each
// test uses its own persona and a fresh sign-in, so revoking it can't affect
// any other spec, and every test restores its persona on the way out.

const REVALIDATION = { timeout: 50_000, intervals: [1_000, 2_000, 5_000] }

test.describe('Session revocation', () => {
  // The role test waits out two ~30s claim-refresh windows, plus margin.
  test.describe.configure({ timeout: 150_000 })

  test('a security stamp change invalidates an existing session on the next request', async () => {
    const persona = PERSONAS.revocation

    await withSignedInContext(persona, async (ctx) => {
      expect(await probeMe(ctx)).toBe(200)

      // What deactivation and a password change both do (UpdateSecurityStampAsync).
      await bumpSecurityStamp(persona.email)

      expect(await probeMe(ctx)).toBe(401)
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

  // The cached user in the tab outlives the cookie, so AuthProvider's
  // background /me check is what signs the UI out on the next load, even on
  // pages that make no API calls.
  test('deactivating a staff member revokes their open session at once, and a reload signs the tab out', async ({
    page,
  }) => {
    const persona = PERSONAS.deactivation
    await setStaffActive(persona.email, true)
    try {
      await signInViaApi(page, persona)
      await page.goto('/')
      await expect(pageHeading(page, 'My Shifts')).toBeVisible()

      await withApiContext({ storageState: storageStateFor('admin') }, async (admin) => {
        expect((await deactivateStaff(admin, persona)).status()).toBe(200)
      })
      expect(await probeMe(page.request)).toBe(401)

      await page.reload()

      await expect(page).toHaveURL('/login')
      expect(await readCachedUser(page)).toBeNull()
    } finally {
      await setStaffActive(persona.email, true)
    }
  })

  test('an inactive staff member is rejected even when their security stamp is unchanged', async () => {
    const persona = PERSONAS.inactiveFlag
    await setStaffActive(persona.email, true)
    try {
      await withSignedInContext(persona, async (ctx) => {
        expect(await probeMe(ctx)).toBe(200)

        // Bypasses the deactivate endpoint, so no stamp rotation: only the
        // per-request IsActive check stands between this cookie and the API.
        await setStaffActive(persona.email, false)
        expect(await probeMe(ctx)).toBe(401)
      })
    } finally {
      await setStaffActive(persona.email, true)
    }
  })
})
