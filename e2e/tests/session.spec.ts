import { test, expect } from '@playwright/test'
import { ENDPOINTS, probeMe } from './helpers/api'
import { SESSION_KEY, loadUser, storageStateFor } from './helpers/auth'
import {
  openSignedIn,
  pageHeading,
  readCachedUser,
  signInButton,
  signOutButton,
  trackRequests,
  usersNavLink,
} from './helpers/ui'

// Client-side session behaviour: route guards, sessionStorage hydration, and
// how the cached user and the session cookie interact. Server-side 401/403
// rules live in authorization-api.spec.ts; sign-out lives in logout.spec.ts.

test.describe('Unauthenticated access', () => {
  test('redirects from the home page to /login', async ({ page }) => {
    await page.goto('/')
    await expect(page).toHaveURL('/login')
    await expect(signInButton(page)).toBeVisible()
  })

  test('redirects from an admin-only route to /login', async ({ page }) => {
    await page.goto('/users')
    await expect(page).toHaveURL('/login')
  })

  test('shows no navigation bar on the login page', async ({ page }) => {
    await page.goto('/login')
    await expect(page.getByRole('banner')).toHaveCount(0)
    await expect(signOutButton(page)).toHaveCount(0)
  })

  test('treats a corrupted sessionStorage entry as signed out', async ({ page }) => {
    await page.goto('/login')
    await page.evaluate((key) => sessionStorage.setItem(key, '{not json'), SESSION_KEY)

    await page.goto('/')

    await expect(page).toHaveURL('/login')
    await expect(signInButton(page)).toBeVisible()
  })
})

test.describe('Admin session', () => {
  test.use({ storageState: storageStateFor('admin') })

  test('sees the Users nav link and can open the Staff page', async ({ page }) => {
    await openSignedIn(page, 'admin')

    await usersNavLink(page).click()

    await expect(page).toHaveURL('/users')
    await expect(page.getByRole('heading', { name: 'Staff' })).toBeVisible()
  })

  test('stays signed in across a reload, including on an admin-only route', async ({ page }) => {
    await openSignedIn(page, 'admin', '/users')
    await expect(page.getByRole('heading', { name: 'Staff' })).toBeVisible()

    await page.reload()

    await expect(page).toHaveURL('/users')
    await expect(page.getByRole('heading', { name: 'Staff' })).toBeVisible()

    await page.goto('/')
    await page.reload()
    await expect(page).toHaveURL('/schedule')
    await expect(pageHeading(page, 'Schedule')).toBeVisible()
  })

  test('is redirected from /login back to their landing page', async ({ page }) => {
    await openSignedIn(page, 'admin', '/login')

    await expect(page).toHaveURL('/schedule')
    await expect(usersNavLink(page)).toBeVisible()
  })
})

test.describe('Employee session', () => {
  test.use({ storageState: storageStateFor('employee') })

  test('does not see the admin-only Users nav link', async ({ page }) => {
    await openSignedIn(page, 'employee')

    await expect(page).toHaveURL('/my-shifts')
    await expect(pageHeading(page, 'My Shifts')).toBeVisible()
    await expect(usersNavLink(page)).toHaveCount(0)
  })

  test('is redirected to their own landing page when visiting the admin-only route directly', async ({ page }) => {
    await openSignedIn(page, 'employee', '/users')

    await expect(page).toHaveURL('/my-shifts')
    await expect(page.getByRole('heading', { name: 'Staff' })).toHaveCount(0)
  })

  test('stays signed in across a reload', async ({ page }) => {
    await openSignedIn(page, 'employee')

    await page.reload()

    await expect(page).toHaveURL('/my-shifts')
    await expect(pageHeading(page, 'My Shifts')).toBeVisible()
  })
})

// StaffRole "Manager" is a job title only — the Auth Role is still Employee,
// and that's all route gating may look at.
test.describe('Employee session with the Manager job title', () => {
  test.use({ storageState: storageStateFor('manager-employee') })

  test('has only the Employee auth role and no admin navigation', async ({ page }) => {
    expect(loadUser('manager-employee').roles).toEqual(['Employee'])

    await openSignedIn(page, 'manager-employee')

    await expect(usersNavLink(page)).toHaveCount(0)
    await expect(page.getByRole('banner').getByText('Employee', { exact: true })).toBeVisible()
    await expect(page.getByRole('banner').getByText('Manager', { exact: true })).toHaveCount(0)
  })

  test('is redirected to their own landing page when visiting the admin-only route directly', async ({ page }) => {
    await openSignedIn(page, 'manager-employee', '/users')

    await expect(page).toHaveURL('/my-shifts')
  })
})

test.describe('Cached user vs. session cookie', () => {
  test.describe('cookie present, sessionStorage empty', () => {
    test.use({ storageState: storageStateFor('employee') })

    test('renders as signed out without calling /me, even though the cookie is still valid', async ({ page }) => {
      const meRequests = trackRequests(page, ENDPOINTS.me)

      await page.goto('/')

      // AuthProvider only hydrates from sessionStorage, and only checks /me
      // when it has a cached user to confirm, so a valid cookie alone doesn't
      // sign the UI in...
      await expect(page).toHaveURL('/login')
      expect(meRequests).toHaveLength(0)
      // ...even though the server would still accept it.
      expect(await probeMe(page.request)).toBe(200)
    })
  })

  test.describe('sessionStorage present, cookie missing', () => {
    test('the server rejects the stale cached user', async ({ page }) => {
      // Simulates a cookie that expired or was cleared while the tab kept its
      // sessionStorage: seed the cache with no cookie in the context at all.
      await openSignedIn(page, 'employee')

      // The client cache is only a display hint — the API is the authority...
      expect(await probeMe(page.request)).toBe(401)
      // ...and AuthProvider's background /me check signs the UI out.
      await expect(page).toHaveURL('/login')
      expect(await readCachedUser(page)).toBeNull()
    })
  })

  test.describe('cookie cleared mid-session', () => {
    test.use({ storageState: storageStateFor('employee') })

    test('the server stops accepting requests from the tab', async ({ page, context }) => {
      await openSignedIn(page, 'employee')
      expect(await probeMe(page.request)).toBe(200)

      await context.clearCookies()

      expect(await probeMe(page.request)).toBe(401)
    })
  })
})

test.describe('Multiple tabs', () => {
  test.use({ storageState: storageStateFor('employee') })

  test('a fresh tab shares the cookie but not the sessionStorage cache, so it starts signed out', async ({
    page,
    context,
  }) => {
    await openSignedIn(page, 'employee')
    await expect(pageHeading(page, 'My Shifts')).toBeVisible()

    const secondTab = await context.newPage()
    await secondTab.goto('/')

    await expect(secondTab).toHaveURL('/login')
    expect(await probeMe(secondTab.request)).toBe(200)
    // The original tab is unaffected.
    await page.reload()
    await expect(pageHeading(page, 'My Shifts')).toBeVisible()
  })

  test('a tab opened from the app inherits the sessionStorage cache and starts signed in', async ({
    page,
    context,
  }) => {
    await openSignedIn(page, 'employee')

    const [popup] = await Promise.all([
      context.waitForEvent('page'),
      page.evaluate(() => window.open('/', '_blank')),
    ])
    await popup.waitForLoadState()

    // Browsers copy sessionStorage into tabs opened via window.open.
    await expect(popup).toHaveURL('/my-shifts')
    await expect(pageHeading(popup, 'My Shifts')).toBeVisible()
  })
})
