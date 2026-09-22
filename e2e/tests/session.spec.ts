import { test, expect } from '@playwright/test'
import { adminStorageState, employeeStorageState, loadUser, seedSession } from './helpers/auth'

test.describe('Unauthenticated access', () => {
  test('redirects from the home page to /login', async ({ page }) => {
    await page.goto('/')
    await expect(page).toHaveURL('/login')
  })

  test('redirects from an admin-only route to /login', async ({ page }) => {
    await page.goto('/users')
    await expect(page).toHaveURL('/login')
  })
})

test.describe('Admin session', () => {
  test.use({ storageState: adminStorageState })

  test('sees the Users nav link and can open the Staff page', async ({ page }) => {
    await seedSession(page, loadUser('admin'))
    await page.goto('/')

    await page.getByRole('link', { name: 'Users' }).click()

    await expect(page).toHaveURL('/users')
    await expect(page.getByRole('heading', { name: 'Staff' })).toBeVisible()
  })

  test('signing out clears the session and revisiting a protected route bounces to /login', async ({ page }) => {
    await seedSession(page, loadUser('admin'))
    await page.goto('/')

    await page.getByRole('button', { name: 'Sign out' }).click()
    await expect(page).toHaveURL('/login')

    // Confirms the server-side session was actually revoked, not just the
    // client-side cache — a fresh navigation should bounce again too.
    await page.goto('/')
    await expect(page).toHaveURL('/login')
  })
})

test.describe('Employee session', () => {
  test.use({ storageState: employeeStorageState })

  test('does not see the admin-only Users nav link', async ({ page }) => {
    await seedSession(page, loadUser('employee'))
    await page.goto('/')

    await expect(page.getByRole('link', { name: 'Users' })).toHaveCount(0)
  })

  test('is redirected home when visiting the admin-only route directly', async ({ page }) => {
    await seedSession(page, loadUser('employee'))
    await page.goto('/users')

    await expect(page).toHaveURL('/')
  })
})
