import { test, expect, type APIRequestContext } from '@playwright/test'
import { ENDPOINTS, login, setCookieHeader, setsAuthCookie } from './helpers/api'
import { ADMIN, INVALID_CREDENTIALS, PERSONAS, UNKNOWN_USER, authUserFor, type Credentials } from './helpers/auth'

// Server-side login rules (AuthService.LoginAsync / AuthController.Login),
// exercised directly against POST /api/auth/login. UI rendering of these
// failures is covered by login.spec.ts; this file owns the rules themselves.

// Every rejected sign-in must look exactly like this, whatever the reason.
const REJECTED = { status: 401, body: JSON.stringify({ error: INVALID_CREDENTIALS }), setsAuthCookie: false }

async function attempt(request: APIRequestContext, credentials: Credentials) {
  const response = await login(request, credentials)
  return { status: response.status(), body: await response.text(), setsAuthCookie: setsAuthCookie(response) }
}

async function failAttempts(request: APIRequestContext, email: string, count: number) {
  for (let i = 0; i < count; i++) {
    const { status } = await attempt(request, { email, password: `wrong-${i}` })
    expect(status, `wrong-password attempt ${i + 1} for ${email}`).toBe(401)
  }
}

test.describe('Login API: no user enumeration', () => {
  test('unknown email, wrong password, and deactivated account are indistinguishable', async ({ request }) => {
    expect(await attempt(request, UNKNOWN_USER)).toEqual(REJECTED)
    expect(await attempt(request, { email: PERSONAS.wrongPassword.email, password: 'not-the-password' })).toEqual(
      REJECTED,
    )
    expect(await attempt(request, PERSONAS.deactivated)).toEqual(REJECTED)
  })
})

test.describe('Login API: account lockout', () => {
  test('locks the account after 5 failed attempts, and a locked account looks like any other failure', async ({
    request,
  }) => {
    // Identity lockout (Program.cs: MaxFailedAccessAttempts = 5, 5 min). Reset
    // at the start of every run by global-setup.ts.
    await failAttempts(request, PERSONAS.lockout.email, 5)

    // The correct password is now refused too — with the same generic body,
    // so the lockout itself doesn't confirm the account exists.
    expect(await attempt(request, PERSONAS.lockout)).toEqual(REJECTED)
  })

  test('a successful sign-in resets the failed-attempt counter', async ({ request }) => {
    const persona = PERSONAS.counterReset

    // 4 failures (one short of lockout), then success, then 4 more failures —
    // if the counter weren't reset this would be 8 and the account would lock.
    await failAttempts(request, persona.email, 4)
    expect((await attempt(request, persona)).status).toBe(200)
    await failAttempts(request, persona.email, 4)

    expect((await attempt(request, persona)).status).toBe(200)
  })
})

test.describe('Login API: request validation', () => {
  test('rejects a malformed email with 400 before checking credentials', async ({ request }) => {
    const response = await login(request, { email: 'not-an-email', password: 'whatever123' })
    expect(response.status()).toBe(400)
    expect((await response.json()).errors).toHaveProperty('Email')
  })

  test('rejects missing email and password with 400', async ({ request }) => {
    const response = await login(request, {})
    expect(response.status()).toBe(400)
    const { errors } = await response.json()
    expect(errors).toHaveProperty('Email')
    expect(errors).toHaveProperty('Password')
  })

  test('rejects empty-string credentials with 400', async ({ request }) => {
    const response = await login(request, { email: '', password: '' })
    expect(response.status()).toBe(400)
  })

  test('rejects a non-JSON body', async ({ request }) => {
    const response = await request.post(ENDPOINTS.login, {
      headers: { 'Content-Type': 'text/plain' },
      data: `email=${ADMIN.email}&password=${ADMIN.password}`,
    })
    expect(response.status()).toBe(415)
    expect(setsAuthCookie(response)).toBe(false)
  })

  test('only accepts POST', async ({ request }) => {
    const response = await request.get(ENDPOINTS.login)
    expect(response.status()).toBe(405)
  })
})

test.describe('Login API: successful sign-in', () => {
  test('returns the user and sets an HttpOnly auth cookie', async ({ request }) => {
    const response = await login(request, PERSONAS.employee)

    expect(response.status()).toBe(200)
    expect(await response.json()).toEqual(authUserFor(PERSONAS.employee))
    expect(setsAuthCookie(response)).toBe(true)
    const setCookie = setCookieHeader(response).toLowerCase()
    expect(setCookie).toContain('httponly')
    expect(setCookie).toContain('samesite=lax')
  })

  test('matches the email case-insensitively', async ({ request }) => {
    const { email, password } = PERSONAS.employee
    const response = await login(request, { email: email.toUpperCase(), password })
    expect(response.status()).toBe(200)
    expect((await response.json()).email).toBe(email)
  })

  test('treats the password case-sensitively', async ({ request }) => {
    const { email, password } = PERSONAS.wrongPassword
    expect((await attempt(request, { email, password: password.toLowerCase() })).status).toBe(401)
  })
})
