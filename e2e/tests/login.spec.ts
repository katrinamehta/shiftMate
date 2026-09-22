import { test, expect } from '@playwright/test'

// The login rate limiter (5/min) only applies in Production, not here — see
// server/Program.cs — so this file is free to drive the real login form.
test.describe('Login page', () => {
  test('shows validation errors for empty fields without calling the server', async ({ page }) => {
    await page.goto('/login')

    await page.getByRole('button', { name: 'Sign in' }).click()

    await expect(page.getByText('Enter a valid email address')).toBeVisible()
    await expect(page.getByText('Password is required')).toBeVisible()
    await expect(page).toHaveURL('/login')
  })

  test('shows a server error for an unknown email', async ({ page }) => {
    await page.goto('/login')

    // A non-existent email fails AuthService's `user is null` check, before
    // CheckPasswordSignInAsync ever runs — so this can't trip Identity's
    // account lockout for a real account the way a wrong password would.
    await page.getByLabel('Email').fill('nobody@shiftmate.com')
    await page.getByLabel('Password').fill('whatever123')
    await page.getByRole('button', { name: 'Sign in' }).click()

    await expect(page.getByRole('alert')).toHaveText('Invalid credentials.')
    await expect(page).toHaveURL('/login')
  })

  test('signs in the seeded admin and lands on the home page', async ({ page }) => {
    await page.goto('/login')

    await page.getByLabel('Email').fill('manager@shiftmate.com')
    await page.getByLabel('Password').fill('Admin123!')
    await page.getByRole('button', { name: 'Sign in' }).click()

    await expect(page).toHaveURL('/')
    await expect(page.getByRole('heading', { name: 'Welcome back, John.' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Users' })).toBeVisible()
  })
})
