import { test, expect, type Page } from '@playwright/test'
import { ENDPOINTS } from './helpers/api'
import { ADMIN, AUTH_COOKIE, INVALID_CREDENTIALS, PERSONAS, UNKNOWN_USER, authUserFor } from './helpers/auth'
import {
  fillLoginForm,
  getAuthCookie,
  pageHeading,
  readCachedUser,
  signInButton,
  submitLoginForm,
  trackRequests,
  usersNavLink,
} from './helpers/ui'

// The login rate limiter (5/min) only applies in Production, not here — see
// server/Program.cs — so this file is free to drive the real login form.
//
// Wrong-password attempts go only against PERSONAS.wrongPassword (lockout reset
// every run by global-setup.ts), never the seeded Admin: AuthService.LoginAsync
// uses lockoutOnFailure: true, and locking out the Admin would break the suite.

const { employee, wrongPassword, deactivated } = PERSONAS

async function expectSignInRejected(page: Page, message = INVALID_CREDENTIALS) {
  await expect(page.getByRole('alert')).toHaveText(message)
  await expect(page).toHaveURL('/login')
  expect(await getAuthCookie(page.context())).toBeUndefined()
  expect(await readCachedUser(page)).toBeNull()
}

test.describe('Login form: client-side validation', () => {
  test('shows validation errors for empty fields without calling the server', async ({ page }) => {
    const requests = trackRequests(page, ENDPOINTS.login)
    await page.goto('/login')

    await signInButton(page).click()

    await expect(page.getByText('Enter a valid email address')).toBeVisible()
    await expect(page.getByText('Password is required')).toBeVisible()
    await expect(page).toHaveURL('/login')
    expect(requests).toHaveLength(0)
  })

  for (const malformed of ['not-an-email', 'missing-domain@', '@shiftmate.com', 'two@@shiftmate.com']) {
    test(`rejects malformed email "${malformed}" without calling the server`, async ({ page }) => {
      const requests = trackRequests(page, ENDPOINTS.login)
      await page.goto('/login')

      await submitLoginForm(page, { email: malformed, password: 'whatever123' })

      await expect(page.getByText('Enter a valid email address')).toBeVisible()
      await expect(page.getByText('Password is required')).toHaveCount(0)
      expect(requests).toHaveLength(0)
    })
  }

  test('requires a password even when the email is valid', async ({ page }) => {
    const requests = trackRequests(page, ENDPOINTS.login)
    await page.goto('/login')

    await submitLoginForm(page, { email: ADMIN.email, password: '' })

    await expect(page.getByText('Password is required')).toBeVisible()
    await expect(page.getByText('Enter a valid email address')).toHaveCount(0)
    expect(requests).toHaveLength(0)
  })

  test('masks the password field', async ({ page }) => {
    await page.goto('/login')
    await expect(page.getByLabel('Password')).toHaveAttribute('type', 'password')
  })
})

test.describe('Login form: rejected credentials', () => {
  test('shows a generic error for an unknown email', async ({ page }) => {
    await page.goto('/login')

    await submitLoginForm(page, UNKNOWN_USER)

    await expectSignInRejected(page)
  })

  test('shows the same generic error for a wrong password on a real account', async ({ page }) => {
    await page.goto('/login')

    // Passwords aren't trimmed — a trailing space is just a wrong password.
    await submitLoginForm(page, { email: wrongPassword.email, password: `${wrongPassword.password} ` })

    // Identical to the unknown-email message: no user-enumeration leak.
    await expectSignInRejected(page)
  })

  test('a deactivated staff member cannot sign in and sees the same generic error', async ({ page }) => {
    await page.goto('/login')

    // Correct password — AuthService rejects on Staff.IsActive after the
    // password check, and must not reveal that the account exists.
    await submitLoginForm(page, deactivated)

    await expectSignInRejected(page)
  })

  test('clears the previous error and signs in after correcting the credentials', async ({ page }) => {
    await page.goto('/login')
    await submitLoginForm(page, UNKNOWN_USER)
    await expect(page.getByRole('alert')).toHaveText(INVALID_CREDENTIALS)

    await submitLoginForm(page, employee)

    await expect(page).toHaveURL('/my-shifts')
    await expect(page.getByRole('alert')).toHaveCount(0)
  })

  test('shows a connectivity error when the API is unreachable', async ({ page }) => {
    await page.route(ENDPOINTS.login, (route) => route.abort('connectionrefused'))
    await page.goto('/login')

    await submitLoginForm(page, ADMIN)

    await expectSignInRejected(page, 'Could not reach the server.')
  })

  test('disables the submit button while a sign-in is in flight', async ({ page }) => {
    let release!: () => void
    const held = new Promise<void>((resolve) => (release = resolve))
    await page.route(ENDPOINTS.login, async (route) => {
      await held
      await route.continue()
    })
    await page.goto('/login')

    await submitLoginForm(page, UNKNOWN_USER)

    await expect(page.getByRole('button', { name: 'Signing in…' })).toBeDisabled()
    release()
    await expect(signInButton(page)).toBeEnabled()
    await expect(page.getByRole('alert')).toHaveText(INVALID_CREDENTIALS)
  })
})

test.describe('Login form: successful sign-in', () => {
  test('signs in the seeded admin and lands on the schedule page', async ({ page }) => {
    await page.goto('/login')

    await submitLoginForm(page, ADMIN)

    // LandingRedirect sends Admin -> /schedule.
    await expect(page).toHaveURL('/schedule')
    await expect(pageHeading(page, 'Schedule')).toBeVisible()
    await expect(usersNavLink(page)).toBeVisible()
    await expect(page.getByRole('banner')).toContainText('John Doe')
    await expect(page.getByRole('banner').getByText('Admin', { exact: true })).toBeVisible()
  })

  test('signs in an employee, lands on their shifts page, and hides admin navigation', async ({ page }) => {
    await page.goto('/login')

    await submitLoginForm(page, employee)

    // LandingRedirect sends Employee -> /my-shifts.
    await expect(page).toHaveURL('/my-shifts')
    await expect(pageHeading(page, 'My Shifts')).toBeVisible()
    await expect(usersNavLink(page)).toHaveCount(0)
    await expect(page.getByRole('banner')).toContainText(employee.name)
    await expect(page.getByRole('banner').getByText('Employee', { exact: true })).toBeVisible()
  })

  test('caches the login response in sessionStorage and sets the auth cookie', async ({ page }) => {
    await page.goto('/login')

    await submitLoginForm(page, employee)
    await expect(page).toHaveURL('/my-shifts')

    expect(await readCachedUser(page)).toEqual(authUserFor(employee))

    const cookie = await getAuthCookie(page.context())
    expect(cookie).toBeDefined()
    expect(cookie!.httpOnly).toBe(true)
    expect(cookie!.sameSite).toBe('Lax')
    // HttpOnly: page script can never read the session cookie.
    expect(await page.evaluate(() => document.cookie)).not.toContain(AUTH_COOKIE)
  })

  test('submits with the Enter key', async ({ page }) => {
    await page.goto('/login')

    await fillLoginForm(page, employee)
    await page.getByLabel('Password').press('Enter')

    await expect(page).toHaveURL('/my-shifts')
  })

  test('ignores leading and trailing whitespace around the email', async ({ page }) => {
    await page.goto('/login')

    // <input type="email"> strips surrounding whitespace from its value.
    await submitLoginForm(page, { ...employee, email: `  ${employee.email}  ` })

    await expect(page).toHaveURL('/my-shifts')
  })

  test('after being bounced from a protected route, signing in lands on the landing page', async ({ page }) => {
    await page.goto('/users')
    await expect(page).toHaveURL('/login')

    await submitLoginForm(page, ADMIN)

    // RequireAuth doesn't carry the originally requested route through to
    // /login, so there's no return-to redirect — every sign-in lands on '/',
    // which LandingRedirect then sends on to the role's own landing page.
    await expect(page).toHaveURL('/schedule')
  })
})
