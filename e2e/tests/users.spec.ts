import { test as base, expect, type Page } from '@playwright/test'
import { createStaff, deactivateStaff, findStaff, probeMe, withApiContext, withSignedInContext } from './helpers/api'
import { storageStateFor, uniquePersona, type Persona } from './helpers/auth'
import { openSignedIn } from './helpers/ui'

// Happy-path CRUD on the Admin-only Staff page (/users): list, add, edit and
// deactivate (the UI's "delete" — a soft delete, POST /api/staff/{id}/deactivate).
// Route gating lives in session.spec.ts and API authorization in
// authorization-api.spec.ts, so neither is re-tested here.
//
// Every test that mutates staff works on its own uniquePersona account, never
// on the seeded Admin or a shared persona. The `staff` fixture deactivates
// whatever a test created once it finishes, so the persistent test DB's roster
// doesn't grow run over run.

interface StaffFixture {
  // Creates a unique staff member through the API (phone 555-867-5309).
  create: (label: string, staffRole?: Persona['staffRole']) => Promise<Persona>
  // Registers a member created some other way (e.g. through the UI) for cleanup.
  track: (persona: Persona) => Persona
}

const test = base.extend<{ staff: StaffFixture }>({
  staff: async ({}, use) => {
    const created: Persona[] = []
    await withApiContext({ storageState: storageStateFor('admin') }, async (admin) => {
      await use({
        create: async (label, staffRole) => {
          const persona = uniquePersona(label, staffRole)
          const response = await createStaff(admin, persona)
          expect(response.status(), await response.text()).toBe(201)
          created.push(persona)
          return persona
        },
        track: (persona) => {
          created.push(persona)
          return persona
        },
      })
      for (const persona of created) {
        if (await findStaff(admin, persona.email)) await deactivateStaff(admin, persona)
      }
    })
  },
})

const staffRow = (page: Page, email: string) => page.getByRole('row').filter({ hasText: email })
const notice = (page: Page) => page.getByRole('status')

test.describe('Staff management as Admin', () => {
  test.use({ storageState: storageStateFor('admin') })

  test.describe('Read', () => {
    test('lists staff, including the seeded Admin', async ({ page }) => {
      await openSignedIn(page, 'admin', '/users')

      await expect(page.getByRole('heading', { name: 'Staff', level: 1 })).toBeVisible()
      for (const column of ['Name', 'Role', 'Phone', 'Email']) {
        await expect(page.getByRole('columnheader', { name: column, exact: true })).toBeVisible()
      }

      const admin = staffRow(page, 'manager@shiftmate.com')
      await expect(admin.getByRole('cell', { name: 'John Doe', exact: true })).toBeVisible()
      await expect(admin.getByRole('cell', { name: 'Manager', exact: true })).toBeVisible()
      await expect(admin.getByRole('button', { name: 'Edit John Doe' })).toBeVisible()
    })

    test('lists a staff member created through the API with their details', async ({ page, staff }) => {
      const member = await staff.create('read', 'Cook')

      await openSignedIn(page, 'admin', '/users')

      const row = staffRow(page, member.email)
      await expect(row.getByRole('cell', { name: member.name, exact: true })).toBeVisible()
      await expect(row.getByRole('cell', { name: 'Cook', exact: true })).toBeVisible()
      await expect(row.getByRole('cell', { name: '(555) 867-5309', exact: true })).toBeVisible()
      await expect(row.getByRole('button', { name: `Deactivate ${member.name}` })).toBeVisible()
    })
  })

  test.describe('Create', () => {
    test('adds a staff member through the form, who appears in the list and can sign in', async ({
      page,
      staff,
    }) => {
      const member = staff.track(uniquePersona('create', 'Manager'))
      await openSignedIn(page, 'admin', '/users')

      await page.getByRole('button', { name: 'Add staff', exact: true }).click()
      const dialog = page.getByRole('dialog', { name: 'Add staff member' })
      await dialog.getByLabel('Full name').fill(member.name)
      await dialog.getByLabel('Role').selectOption(member.staffRole)
      await dialog.getByLabel('Phone').fill('416-555-0123')
      await dialog.getByLabel('Email').fill(member.email)
      await dialog.getByLabel('Temporary password').fill(member.password)
      await dialog.getByRole('button', { name: 'Add staff member' }).click()

      await expect(dialog).toBeHidden()
      await expect(notice(page)).toHaveText(`${member.name} was added to the roster.`)
      const row = staffRow(page, member.email)
      await expect(row.getByRole('cell', { name: member.name, exact: true })).toBeVisible()
      await expect(row.getByRole('cell', { name: 'Manager', exact: true })).toBeVisible()
      await expect(row.getByRole('cell', { name: '(416) 555-0123', exact: true })).toBeVisible()

      // Persisted, not just rendered from the create response.
      await page.reload()
      await expect(staffRow(page, member.email)).toBeVisible()

      // Creating staff also creates their login account.
      await withSignedInContext(member, async (ctx) => {
        expect(await probeMe(ctx)).toBe(200)
      })
    })
  })

  test.describe('Update', () => {
    test("edits a staff member's name, role and phone, and the list shows the changes", async ({
      page,
      staff,
    }) => {
      const member = await staff.create('update', 'Server')
      const newName = `${member.name} Renamed`
      await openSignedIn(page, 'admin', '/users')

      await page.getByRole('button', { name: `Edit ${member.name}` }).click()
      const dialog = page.getByRole('dialog', { name: 'Edit staff member' })
      // Pre-filled with the member's current details.
      await expect(dialog.getByLabel('Full name')).toHaveValue(member.name)
      await expect(dialog.getByLabel('Email')).toHaveValue(member.email)

      await dialog.getByLabel('Full name').fill(newName)
      await dialog.getByLabel('Role').selectOption('Cook')
      await dialog.getByLabel('Phone').fill('(604) 555-0199')
      await dialog.getByLabel('New password').fill('Changed456!')
      await dialog.getByRole('button', { name: 'Save changes' }).click()

      await expect(dialog).toBeHidden()
      await expect(notice(page)).toHaveText(`${newName} was updated.`)
      const row = staffRow(page, member.email)
      await expect(row.getByRole('cell', { name: newName, exact: true })).toBeVisible()
      await expect(row.getByRole('cell', { name: 'Cook', exact: true })).toBeVisible()
      await expect(row.getByRole('cell', { name: '(604) 555-0199', exact: true })).toBeVisible()
      await expect(page.getByRole('cell', { name: member.name, exact: true })).toHaveCount(0)

      await page.reload()
      await expect(staffRow(page, member.email).getByRole('cell', { name: newName, exact: true })).toBeVisible()

      // The new password took effect.
      await withSignedInContext({ email: member.email, password: 'Changed456!' }, async (ctx) => {
        expect(await probeMe(ctx)).toBe(200)
      })
    })

    test('saves an edit with the password left blank, keeping the current password', async ({ page, staff }) => {
      const member = await staff.create('keep-password', 'Server')
      const newName = `${member.name} Edited`
      await openSignedIn(page, 'admin', '/users')

      await page.getByRole('button', { name: `Edit ${member.name}` }).click()
      const dialog = page.getByRole('dialog', { name: 'Edit staff member' })
      await expect(dialog.getByLabel('New password')).toHaveValue('')
      await dialog.getByLabel('Full name').fill(newName)

      const updateRequest = page.waitForRequest((req) => req.method() === 'PUT' && req.url().includes('/api/staff/'))
      await dialog.getByRole('button', { name: 'Save changes' }).click()

      // A blank password is left out of the request entirely.
      expect((await updateRequest).postDataJSON()).not.toHaveProperty('password')
      await expect(dialog).toBeHidden()
      await expect(notice(page)).toHaveText(`${newName} was updated.`)
      await expect(staffRow(page, member.email).getByRole('cell', { name: newName, exact: true })).toBeVisible()

      // The original password still works.
      await withSignedInContext(member, async (ctx) => {
        expect(await probeMe(ctx)).toBe(200)
      })
    })
  })

  test.describe('Delete', () => {
    test('deactivates a staff member after confirming, removing them from the list', async ({ page, staff }) => {
      const member = await staff.create('delete', 'Cook')
      await openSignedIn(page, 'admin', '/users')
      await expect(staffRow(page, member.email)).toBeVisible()

      await page.getByRole('button', { name: `Deactivate ${member.name}` }).click()
      const dialog = page.getByRole('alertdialog', { name: 'Deactivate staff member' })
      await expect(dialog).toContainText(member.name)
      await dialog.getByRole('button', { name: 'Deactivate', exact: true }).click()

      await expect(dialog).toBeHidden()
      await expect(notice(page)).toHaveText(`${member.name} was deactivated.`)
      await expect(staffRow(page, member.email)).toHaveCount(0)

      await page.reload()
      await expect(staffRow(page, 'manager@shiftmate.com')).toBeVisible()
      await expect(staffRow(page, member.email)).toHaveCount(0)
    })
  })
})
