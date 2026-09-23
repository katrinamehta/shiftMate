import { request, type APIRequestContext, type APIResponse } from '@playwright/test'
import { AUTH_COOKIE, type AuthUser, type Credentials, type Persona } from './auth'

export const API_URL = 'http://localhost:5169'

export const ENDPOINTS = {
  login: `${API_URL}/api/auth/login`,
  logout: `${API_URL}/api/auth/logout`,
  me: `${API_URL}/api/auth/me`,
  staff: `${API_URL}/api/staff`,
  shifts: `${API_URL}/api/shifts`,
  shiftsMine: `${API_URL}/api/shifts/mine`,
} as const

// Partial so request-validation specs can send incomplete bodies.
export function login(ctx: APIRequestContext, credentials: Partial<Credentials>) {
  return ctx.post(ENDPOINTS.login, { data: credentials })
}

// A login that must succeed. Throws rather than using `expect` so global
// setup can use it too.
export async function signIn(ctx: APIRequestContext, credentials: Credentials): Promise<AuthUser> {
  const response = await login(ctx, credentials)
  if (!response.ok()) {
    throw new Error(`Could not log in as ${credentials.email}: ${response.status()} ${await response.text()}`)
  }
  return (await response.json()) as AuthUser
}

export function getMe(ctx: APIRequestContext) {
  return ctx.get(ENDPOINTS.me)
}

export function createStaff(ctx: APIRequestContext, persona: Persona) {
  return ctx.post(ENDPOINTS.staff, {
    data: {
      email: persona.email,
      password: persona.password,
      name: persona.name,
      phoneNumber: '555-867-5309',
      role: persona.staffRole,
    },
  })
}

// Shape of GET /api/staff entries (server/Models/StaffResponse.cs).
export interface StaffMember {
  id: number
  name: string
  email: string
  role: Persona['staffRole']
  phoneNumber: string
  isActive: boolean
  isAdmin: boolean
}

// The active staff member with `email`, or undefined. Looks up by email rather
// than searching by name, so it still finds a member whose name a spec changed.
// `adminCtx` must be signed in as the Admin.
export async function findStaff(adminCtx: APIRequestContext, email: string): Promise<StaffMember | undefined> {
  const list = await adminCtx.get(ENDPOINTS.staff)
  if (!list.ok()) throw new Error(`findStaff: GET /api/staff returned ${list.status()}`)
  return ((await list.json()) as StaffMember[]).find((s) => s.email === email)
}

// Deactivates `persona` through the real endpoint. `adminCtx` must be signed in
// as the Admin.
export async function deactivateStaff(adminCtx: APIRequestContext, persona: Persona) {
  const member = await findStaff(adminCtx, persona.email)
  if (!member) throw new Error(`deactivateStaff: ${persona.email} is not an active staff member`)
  return adminCtx.post(`${ENDPOINTS.staff}/${member.id}/deactivate`)
}

// The restaurant's single configured timezone (server/appsettings.json
// Restaurant:TimeZoneId), not overridden for the E2E Testing profile.
const RESTAURANT_TIME_ZONE = 'America/New_York'

// Shape of GET /api/shifts and /api/shifts/mine entries (server/Models/ShiftResponse.cs).
export interface ApiShift {
  id: number
  date: string
  startTime: string
  endTime: string
  endsNextDay: boolean
  role: Persona['staffRole']
  assignedStaffId: number | null
  assignedStaffName: string | null
  status: 'Assigned' | 'Unassigned'
}

// Shape of GET /api/shifts and /api/shifts/mine (server/Models/WeekScheduleResponse.cs).
export interface WeekSchedule {
  weekStart: string
  shifts: ApiShift[]
}

export interface CreateShiftInput {
  date: string
  startTime: string
  endTime: string
  role: Persona['staffRole']
  assignedStaffId?: number | null
}

// A start/end time an hour from now, expressed as the restaurant-local
// date/HH:mm strings CreateShiftRequest expects. An hour out is always past
// ShiftService's "shifts can't be created in the past" check, and — outside
// the rare run that starts within the last hour of Sunday in the restaurant's
// timezone — still falls in the current week, so the seeded shift shows up in
// this week's GET /api/shifts and /api/shifts/mine.
export function soonShiftTimes() {
  const start = new Date(Date.now() + 60 * 60 * 1000)
  const end = new Date(start.getTime() + 60 * 60 * 1000)
  const partsOf = (date: Date) => {
    const parts = Object.fromEntries(
      new Intl.DateTimeFormat('en-CA', {
        timeZone: RESTAURANT_TIME_ZONE,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      })
        .formatToParts(date)
        .map((p) => [p.type, p.value]),
    )
    return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` }
  }
  const from = partsOf(start)
  const to = partsOf(end)
  return { date: from.date, startTime: from.time, endTime: to.time }
}

// Creates a shift through the real endpoint. `adminCtx` must be signed in as
// the Admin — POST /api/shifts is Admin-only.
export function createShift(adminCtx: APIRequestContext, input: CreateShiftInput) {
  return adminCtx.post(ENDPOINTS.shifts, { data: input })
}

// Deletes a shift through the real endpoint. `adminCtx` must be signed in as
// the Admin.
export function deleteShift(adminCtx: APIRequestContext, id: number) {
  return adminCtx.delete(`${ENDPOINTS.shifts}/${id}`)
}

// GET /api/shifts/mine — self-scoped, works for any authenticated session.
export function getMyWeek(ctx: APIRequestContext, weekStart?: string) {
  return ctx.get(ENDPOINTS.shiftsMine, weekStart ? { params: { weekStart } } : undefined)
}

export function setCookieHeader(response: APIResponse) {
  return response.headers()['set-cookie'] ?? ''
}

export function setsAuthCookie(response: APIResponse) {
  return setCookieHeader(response).includes(`${AUTH_COOKIE}=`)
}

export async function probeMe(ctx: APIRequestContext): Promise<number> {
  return (await getMe(ctx)).status()
}

// POST /api/staff with an empty body: an Admin gets past [Authorize(Roles = "Admin")]
// and fails model validation (400) without creating anything; an Employee is
// rejected by authorization first (403); no session at all is 401. Lets specs
// probe Admin API access without writing data.
export async function probeAdminApi(ctx: APIRequestContext): Promise<number> {
  return (await ctx.post(ENDPOINTS.staff, { data: {} })).status()
}

type ContextOptions = Parameters<typeof request.newContext>[0]

// A standalone API context — independent of the page and of any saved
// session — disposed once `fn` settles.
export async function withApiContext<T>(options: ContextOptions, fn: (ctx: APIRequestContext) => Promise<T>) {
  const ctx = await request.newContext(options)
  try {
    return await fn(ctx)
  } finally {
    await ctx.dispose()
  }
}

// A standalone API context freshly signed in as `credentials`, for specs that
// log out, revoke, or re-role a session and must not touch a shared one.
export function withSignedInContext<T>(
  credentials: Credentials,
  fn: (ctx: APIRequestContext, user: AuthUser) => Promise<T>,
) {
  return withApiContext({}, async (ctx) => fn(ctx, await signIn(ctx, credentials)))
}
