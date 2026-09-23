import { test, expect } from '@playwright/test'
import { ENDPOINTS, probeMe, setCookieHeader, signIn, withApiContext } from './helpers/api'
import { AUTH_COOKIE, PERSONAS } from './helpers/auth'
import {
  getAuthCookie,
  pageHeading,
  readCachedUser,
  signInViaApi,
  signOut,
  signOutButton,
  submitLoginForm,
} from './helpers/ui'

// Every test here signs in fresh as the dedicated `lifecycle` persona rather
// than reusing a saved session: signing out must never be able to revoke the
// shared admin/employee sessions other specs depend on (it doesn't today, but
// would the moment logout starts rotating the security stamp — see the fixme
// below). Run in order in one worker so no test's sign-out can race another's.
test.describe.configure({ mode: 'default' })

const persona = PERSONAS.lifecycle

test.describe('Sign out', () => {
  test('clears the cookie and the cached user, and protected routes bounce to /login afterwards', async ({
    page,
    context,
  }) => {
    await signInViaApi(page, persona)
    await page.goto('/')
    await expect(pageHeading(page, 'My Shifts')).toBeVisible()
    expect(await getAuthCookie(context)).toBeDefined()

    await signOut(page)

    await expect(page.getByRole('banner')).toHaveCount(0)
    expect(await getAuthCookie(context)).toBeUndefined()
    expect(await readCachedUser(page)).toBeNull()
    expect(await probeMe(page.request)).toBe(401)

    for (const route of ['/', '/users']) {
      await page.goto(route)
      await expect(page).toHaveURL('/login')
    }
  })

  test('the back button after signing out does not return to protected content', async ({ page }) => {
    await signInViaApi(page, persona)
    // Two protected history entries, so "back" from the post-logout /login
    // lands on a page that was rendered while signed in.
    await page.goto('/')
    await page.goto('/?visit=2')
    await expect(pageHeading(page, 'My Shifts')).toBeVisible()

    await signOut(page)
    await page.goBack()

    await expect(page).toHaveURL('/login')
    await expect(pageHeading(page, 'My Shifts')).toHaveCount(0)
    await expect(signOutButton(page)).toHaveCount(0)
  })

  test('still signs the UI out when the server session is already gone', async ({ page, context }) => {
    await signInViaApi(page, persona)
    await page.goto('/')
    // Wait for the landing page's own data fetch to settle before pulling the
    // cookie — otherwise that in-flight request 401s once the cookie is gone
    // and the global unauthorized handler redirects to /login on its own,
    // before we get a chance to exercise a UI-initiated sign-out below.
    await expect(pageHeading(page, 'My Shifts')).toBeVisible()
    await context.clearCookies()

    // POST /api/auth/logout now 401s; AuthProvider.logout swallows that and
    // clears the local session anyway.
    await signOut(page)

    expect(await readCachedUser(page)).toBeNull()
  })

  test('can sign straight back in through the form after signing out', async ({ page }) => {
    await signInViaApi(page, persona)
    await page.goto('/')
    await signOut(page)

    await submitLoginForm(page, persona)

    await expect(page).toHaveURL('/my-shifts')
    await expect(pageHeading(page, 'My Shifts')).toBeVisible()
  })
})

test.describe('Logout API', () => {
  test('requires an authenticated session', async ({ request }) => {
    expect((await request.post(ENDPOINTS.logout)).status()).toBe(401)
  })

  test('expires the auth cookie in the response', async ({ request }) => {
    await signIn(request, persona)

    const response = await request.post(ENDPOINTS.logout)

    expect(response.status()).toBe(200)
    const setCookie = setCookieHeader(response)
    expect(setCookie).toContain(`${AUTH_COOKIE}=;`)
    expect(setCookie.toLowerCase()).toContain('expires=thu, 01 jan 1970')
    expect(await probeMe(request)).toBe(401)
  })

  // SUSPECTED BUG: logout only tells the browser to delete its cookie
  // (SignInManager.SignOutAsync) — nothing server-side is revoked. The cookie
  // is a self-contained ticket with no server-side session store and the
  // security stamp isn't rotated, so a copy of the cookie taken before logout
  // (e.g. from a shared front-of-house terminal) keeps working for up to the
  // full 8h ExpireTimeSpan. Fix idea: UserManager.UpdateSecurityStampAsync on
  // logout (invalidates within the 30s validation interval), or an ITicketStore.
  test.fixme('a cookie captured before logout is rejected afterwards', async ({ request }) => {
    test.setTimeout(90_000)
    await signIn(request, persona)
    const captured = await request.storageState()

    expect((await request.post(ENDPOINTS.logout)).status()).toBe(200)

    await withApiContext({ storageState: captured }, async (replay) => {
      await expect.poll(() => probeMe(replay), { timeout: 45_000, intervals: [2_000] }).toBe(401)
    })
  })
})
