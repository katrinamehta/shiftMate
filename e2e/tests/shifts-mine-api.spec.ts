import { test as base, expect } from '@playwright/test'
import {
  createShift,
  createStaff,
  deactivateStaff,
  deleteShift,
  ENDPOINTS,
  findStaff,
  getMyWeek,
  soonShiftTimes,
  withApiContext,
  withSignedInContext,
  type ApiShift,
  type WeekSchedule,
} from './helpers/api'
import { storageStateFor, uniquePersona, type Persona } from './helpers/auth'

// GET /api/shifts/mine (MyShiftsController): the self-scoped, read-only
// counterpart to the Admin-only GET /api/shifts. The staff ID it filters on is
// always resolved server-side from the authenticated principal, never from a
// query/route parameter, so one employee can never read another's schedule —
// that BOLA defense is the one thing worth dedicated coverage here (route
// gating and the general [Authorize] 401/redirect behavior are already
// covered by authorization-api.spec.ts).
//
// Each test works through its own uniquePersona staff members and shifts,
// never a shared persona or the seeded Admin's data, and the fixture cleans
// both up afterward so the persistent test DB doesn't grow run over run.

interface ShiftScenarioFixture {
  // Creates a unique Employee staff member plus a shift assigned to them,
  // starting soon and (barring the Sunday-boundary edge case documented on
  // soonShiftTimes) landing in the current week.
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

test.describe('No session', () => {
  test('GET /api/shifts/mine returns 401, never a redirect', async ({ request }) => {
    const response = await request.get(ENDPOINTS.shiftsMine, { maxRedirects: 0 })
    expect(response.status()).toBe(401)
    expect(response.headers()['location']).toBeUndefined()
  })
})

test.describe('GET /api/shifts/mine', () => {
  test('an employee sees only their own shift for the week, never a co-worker\'s', async ({ shiftScenario }) => {
    const { persona: alice, shift: aliceShift } = await shiftScenario.createAssigned('shifts-mine-a')
    const { persona: bob, shift: bobShift } = await shiftScenario.createAssigned('shifts-mine-b')

    await withSignedInContext(alice, async (aliceCtx) => {
      const response = await getMyWeek(aliceCtx)
      expect(response.status()).toBe(200)
      const schedule = (await response.json()) as WeekSchedule
      const ids = schedule.shifts.map((s) => s.id)

      expect(ids).toContain(aliceShift.id)
      expect(ids).not.toContain(bobShift.id)
      // Everything returned is actually hers — not just that Bob's id is absent.
      expect(schedule.shifts.every((s) => s.assignedStaffId === aliceShift.assignedStaffId)).toBe(true)
    })

    await withSignedInContext(bob, async (bobCtx) => {
      const response = await getMyWeek(bobCtx)
      expect(response.status()).toBe(200)
      const schedule = (await response.json()) as WeekSchedule
      const ids = schedule.shifts.map((s) => s.id)

      expect(ids).toContain(bobShift.id)
      expect(ids).not.toContain(aliceShift.id)
      expect(schedule.shifts.every((s) => s.assignedStaffId === bobShift.assignedStaffId)).toBe(true)
    })
  })
})
