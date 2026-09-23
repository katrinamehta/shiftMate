import { test as base, expect } from '@playwright/test'
import {
  createShift,
  createStaff,
  deactivateStaff,
  deleteShift,
  findStaff,
  soonShiftTimes,
  withApiContext,
  type ApiShift,
} from './helpers/api'
import { storageStateFor, uniquePersona, type Persona } from './helpers/auth'
import { myShiftsNavLink, pageHeading, scheduleNavLink, signInViaApi, usersNavLink } from './helpers/ui'

// Page-level coverage for /my-shifts (MyShiftsPage): landing-route and
// NavBar-visibility rules are already covered in login.spec.ts/session.spec.ts
// (LandingRedirect sending Admin -> /schedule, Employee -> /my-shifts) and
// aren't repeated here. This file is just the one thing those don't cover:
// that a signed-in Employee's own assigned shift actually renders in the
// WeekGrid. Data isolation (never seeing a co-worker's shift) is covered at
// the API level in shifts-mine-api.spec.ts; MyShiftsPage renders whatever
// GET /api/shifts/mine returns, so it isn't re-verified through the UI here.

interface ShiftScenarioFixture {
  createAssigned: (label: string) => Promise<{ persona: Persona; shift: ApiShift }>
}

const test = base.extend<{ shiftScenario: ShiftScenarioFixture }>({
  shiftScenario: async ({}, use) => {
    const createdStaff: Persona[] = []
    const createdShiftIds: number[] = []

    await withApiContext({ storageState: storageStateFor('admin') }, async (admin) => {
      await use({
        createAssigned: async (label) => {
          const persona = uniquePersona(label, 'Server')
          const staffResponse = await createStaff(admin, persona)
          expect(staffResponse.status(), await staffResponse.text()).toBe(201)
          createdStaff.push(persona)

          const member = await findStaff(admin, persona.email)
          if (!member) throw new Error(`shiftScenario: ${persona.email} not found after creation`)

          const shiftResponse = await createShift(admin, {
            ...soonShiftTimes(),
            role: 'Server',
            assignedStaffId: member.id,
          })
          expect(shiftResponse.status(), await shiftResponse.text()).toBe(201)
          const shift = (await shiftResponse.json()) as ApiShift
          createdShiftIds.push(shift.id)

          return { persona, shift }
        },
      })

      for (const id of createdShiftIds) {
        await deleteShift(admin, id)
      }
      for (const persona of createdStaff) {
        if (await findStaff(admin, persona.email)) await deactivateStaff(admin, persona)
      }
    })
  },
})

test('an employee sees their own assigned shift for the current week in the grid', async ({
  page,
  shiftScenario,
}) => {
  const { persona, shift } = await shiftScenario.createAssigned('my-shifts-ui')

  await signInViaApi(page, persona)
  await page.goto('/my-shifts')

  await expect(pageHeading(page, 'My Shifts')).toBeVisible()

  const shiftCard = page.getByRole('button', { name: new RegExp(persona.name) })
  await expect(shiftCard).toBeVisible()
  await expect(shiftCard).toContainText('Server')

  // Read-only for an Employee: no admin nav, and MyShiftsPage never renders
  // create/edit/assign/delete affordances (ShiftDetailsModal already hides
  // those for a non-Admin viewer, per its own unit tests).
  await expect(myShiftsNavLink(page)).toBeVisible()
  await expect(scheduleNavLink(page)).toHaveCount(0)
  await expect(usersNavLink(page)).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Create shift' })).toHaveCount(0)

  // Sanity-check the fixture actually created what the assertions above assume.
  expect(shift.assignedStaffName).toBe(persona.name)
})
