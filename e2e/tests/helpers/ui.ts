import { expect, type BrowserContext, type Page } from '@playwright/test'
import { API_URL, signIn } from './api'
import { AUTH_COOKIE, SESSION_KEY, loadUser, type AuthUser, type Credentials, type SavedSession } from './auth'

// AuthProvider hydrates `user` only from sessionStorage on mount
// (client/src/auth/AuthProvider.tsx) — so restoring the session cookie via
// `storageState` alone still renders the app as signed out. Call this after
// `test.use({ storageState: ... })` to make a test start already
// authenticated, without driving the login form again. With a cached user,
// AuthProvider also confirms the session with one background `/me` call, so a
// seeded user without a valid cookie is signed out again shortly after load.
export async function seedSession(page: Page, user: AuthUser) {
  await page.goto('/login')
  await page.evaluate(([key, u]) => sessionStorage.setItem(key, JSON.stringify(u)), [SESSION_KEY, user] as const)
}

// seedSession, then open `path`. Pass a SavedSession name for the real cached
// user, or an AuthUser to plant a forged one.
export async function openSignedIn(page: Page, user: SavedSession | AuthUser, path = '/') {
  await seedSession(page, typeof user === 'string' ? loadUser(user) : user)
  await page.goto(path)
}

// Real sign-in through the API, for the login/session-lifecycle specs that need
// a *fresh* session they're free to log out of or revoke (rather than the
// shared saved sessions every other spec relies on). `page.request` shares the
// browser context's cookie jar, so the page ends up genuinely signed in.
export async function signInViaApi(page: Page, credentials: Credentials): Promise<AuthUser> {
  const user = await signIn(page.request, credentials)
  await seedSession(page, user)
  return user
}

export async function readCachedUser(page: Page): Promise<AuthUser | null> {
  const raw = await page.evaluate((key) => sessionStorage.getItem(key), SESSION_KEY)
  return raw === null ? null : (JSON.parse(raw) as AuthUser)
}

export async function getAuthCookie(context: BrowserContext) {
  return (await context.cookies(API_URL)).find((c) => c.name === AUTH_COOKIE)
}

// Records the method of every request the page makes to `url`, e.g. to prove
// the client never called the server.
export function trackRequests(page: Page, url: string) {
  const requests: string[] = []
  page.on('request', (req) => {
    if (req.url() === url) requests.push(req.method())
  })
  return requests
}

export const signInButton = (page: Page) => page.getByRole('button', { name: 'Sign in' })
export const signOutButton = (page: Page) => page.getByRole('button', { name: 'Sign out' })
export const usersNavLink = (page: Page) => page.getByRole('link', { name: 'Users' })
export const myShiftsNavLink = (page: Page) => page.getByRole('link', { name: 'My Shifts' })
export const scheduleNavLink = (page: Page) => page.getByRole('link', { name: 'Schedule' })

// The <h1> of whichever page a signed-in visitor lands on. There's no more
// shared "Welcome back" home page (LandingRedirect sends Admin -> /schedule,
// Employee -> /my-shifts), so specs assert the role-specific landing heading
// instead: pageHeading(page, 'Schedule') or pageHeading(page, 'My Shifts').
export const pageHeading = (page: Page, title: string) => page.getByRole('heading', { name: title, level: 1 })

export async function fillLoginForm(page: Page, { email, password }: Credentials) {
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(password)
}

export async function submitLoginForm(page: Page, credentials: Credentials) {
  await fillLoginForm(page, credentials)
  await signInButton(page).click()
}

export async function signOut(page: Page) {
  await signOutButton(page).click()
  await expect(page).toHaveURL('/login')
}
