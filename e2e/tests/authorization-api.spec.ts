import { test, expect } from '@playwright/test'
import { ENDPOINTS, createStaff, getMe, probeAdminApi, probeMe, withApiContext } from './helpers/api'
import { AUTH_COOKIE, loadUser, storageStateFor } from './helpers/auth'
import { openSignedIn, readCachedUser } from './helpers/ui'

// Server-side enforcement. The client's RequireRole / nav hiding is cosmetic;
// these are the checks that actually matter: [Authorize] -> 401 with no valid
// session, [Authorize(Roles = "Admin")] -> 403 for a valid non-Admin session
// (Program.cs maps the cookie handler's login/access-denied redirects to those
// status codes). The built-in `request` fixture picks up `storageState` from
// test.use, so each describe calls the API as that persona.

test.describe('No session', () => {
  test('protected endpoints return 401, never a redirect', async ({ request }) => {
    const me = await request.get(ENDPOINTS.me, { maxRedirects: 0 })
    expect(me.status()).toBe(401)
    expect(me.headers()['location']).toBeUndefined()

    expect(await probeAdminApi(request)).toBe(401)
    expect((await request.post(ENDPOINTS.logout)).status()).toBe(401)
  })

  test('a tampered auth cookie is rejected with 401', async () => {
    const { cookies } = await withApiContext({ storageState: storageStateFor('admin') }, (ctx) => ctx.storageState())
    const forgedCookies = cookies.map((c) =>
      c.name === AUTH_COOKIE ? { ...c, value: `${c.value.slice(0, -8)}AAAAAAAA` } : c,
    )

    await withApiContext({ storageState: { origins: [], cookies: forgedCookies } }, async (forged) => {
      expect(await probeMe(forged)).toBe(401)
      expect(await probeAdminApi(forged)).toBe(401)
    })
  })

  test('a forged sessionStorage user grants no API access', async ({ page }) => {
    // Anyone can write sessionStorage; with no cookie the server must still say no.
    await openSignedIn(page, { email: 'intruder@example.com', staffName: 'Intruder', roles: ['Admin'] })

    expect(await probeMe(page.request)).toBe(401)
    expect(await probeAdminApi(page.request)).toBe(401)
    // The client's background /me check drops the forged user too.
    await expect(page).toHaveURL('/login')
  })
})

test.describe('Admin session', () => {
  test.use({ storageState: storageStateFor('admin') })

  test('/me returns the same user as the login response', async ({ request }) => {
    const me = await getMe(request)
    expect(me.status()).toBe(200)
    expect(await me.json()).toEqual(loadUser('admin'))
    expect(loadUser('admin').roles).toEqual(['Admin'])
  })

  test('is authorized for admin-only endpoints', async ({ request }) => {
    // 400 = past authorization, failed model validation on the empty body.
    expect(await probeAdminApi(request)).toBe(400)
  })
})

test.describe('Employee session', () => {
  test.use({ storageState: storageStateFor('employee') })

  test('/me returns the same user as the login response', async ({ request }) => {
    const me = await getMe(request)
    expect(me.status()).toBe(200)
    expect(await me.json()).toEqual(loadUser('employee'))
  })

  test('is forbidden (403, not 401) from admin-only endpoints', async ({ request }) => {
    expect(await probeAdminApi(request)).toBe(403)
  })

  test('cannot create staff even with a fully valid request', async ({ request }) => {
    const response = await createStaff(request, {
      email: 'e2e.should-not-exist@shiftmate.com',
      password: 'Password123!',
      name: 'E2E Should Not Exist',
      staffRole: 'Server',
    })
    expect(response.status()).toBe(403)
  })

  test('forging the Admin role in sessionStorage does not unlock the API', async ({ page }) => {
    await openSignedIn(page, { ...loadUser('employee'), roles: ['Admin'] })

    // Whatever the client renders from its cache, the cookie's claims decide...
    expect(await probeAdminApi(page.request)).toBe(403)
    // ...and the client's background /me check overwrites the forged role.
    await expect.poll(async () => (await readCachedUser(page))?.roles).toEqual(['Employee'])
  })
})

test.describe('Employee session with the Manager job title', () => {
  test.use({ storageState: storageStateFor('manager-employee') })

  test('is still forbidden from admin-only endpoints', async ({ request }) => {
    expect((await (await getMe(request)).json()).roles).toEqual(['Employee'])

    expect(await probeAdminApi(request)).toBe(403)
  })
})
