import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Shift, WeekSchedule } from '../../../api/shifts'
import { AuthContext, type AuthContextValue } from '../../../auth/AuthContext'
import { apiUrl, server } from '../../../test/server'
import { MyShiftsPage } from './MyShiftsPage'

const closing: Shift = {
  id: 1,
  date: '2026-09-23',
  startTime: '18:00',
  endTime: '02:00',
  endsNextDay: true,
  role: 'Server',
  assignedStaffId: 4,
  assignedStaffName: 'Jordan Lee',
  status: 'Assigned',
}

const prep: Shift = {
  id: 2,
  date: '2026-09-25',
  startTime: '07:30',
  endTime: '15:00',
  endsNextDay: false,
  role: 'Cook',
  assignedStaffId: 4,
  assignedStaffName: 'Jordan Lee',
  status: 'Assigned',
}

// /my-shifts is Employee-only at the route level (see client/src/router.tsx),
// so every real visitor here is an Employee.
const employee: AuthContextValue = {
  user: { email: 'jordan@example.com', staffName: 'Jordan Lee', roles: ['Employee'] },
  login: vi.fn(),
  logout: vi.fn(),
}

// Serves GET /api/shifts/mine and records each weekStart asked for. The tests
// only ever send Mondays, so the server's snap-to-Monday isn't modelled; no
// weekStart means the current week.
function handleWeeks(weeks: Record<string, Shift[]>, current = '2026-09-21') {
  const requested: (string | null)[] = []
  server.use(
    http.get(apiUrl('/api/shifts/mine'), ({ request }) => {
      const weekStart = new URL(request.url).searchParams.get('weekStart')
      requested.push(weekStart)
      const week = weekStart ?? current
      return HttpResponse.json({ weekStart: week, shifts: weeks[week] ?? [] } satisfies WeekSchedule)
    }),
  )
  return { requested }
}

function renderPage() {
  const user = userEvent.setup()
  render(
    <AuthContext.Provider value={employee}>
      <MyShiftsPage />
    </AuthContext.Provider>,
  )
  return { user }
}

const day = (name: string) => screen.getByRole('listitem', { name })

describe('MyShiftsPage', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    vi.setSystemTime(new Date(2026, 8, 21, 9, 0)) // Sep 21, 2026, 9:00 local — before both fixture shifts
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it("shows the current week's shifts under their days", async () => {
    handleWeeks({ '2026-09-21': [closing, prep] })
    renderPage()

    expect(await screen.findByRole('heading', { name: 'Week of Sep 21' })).toBeInTheDocument()
    // Day grouping and per-shift formatting have their own unit tests
    // (WeekGrid.test.tsx, ShiftCard.test.tsx) — this just checks the real
    // week's data reaches the page and lands under the right day.
    expect(within(day('Wed, Sep 23')).getByText('Jordan Lee')).toBeInTheDocument()
    expect(within(day('Fri, Sep 25')).getByText('Jordan Lee')).toBeInTheDocument()
    expect(within(day('Mon, Sep 21')).getByText('No shifts')).toBeInTheDocument()
  })

  it('moves between weeks', async () => {
    const { requested } = handleWeeks({ '2026-09-28': [prep] })
    const { user } = renderPage()
    await screen.findByRole('heading', { name: 'Week of Sep 21' })

    await user.click(screen.getByRole('button', { name: 'Next week ›' }))
    expect(await screen.findByRole('heading', { name: 'Week of Sep 28' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '‹ Prev week' }))
    await screen.findByRole('heading', { name: 'Week of Sep 21' })

    await user.click(screen.getByRole('button', { name: 'This week' }))
    expect(await screen.findByRole('heading', { name: 'Week of Sep 21' })).toBeInTheDocument()

    expect(requested).toEqual([null, '2026-09-28', '2026-09-21', null])
  })

  it('offers a retry when shifts fail to load', async () => {
    let fail = true
    server.use(
      http.get(apiUrl('/api/shifts/mine'), () =>
        fail
          ? new HttpResponse(null, { status: 500 })
          : HttpResponse.json({ weekStart: '2026-09-21', shifts: [] } satisfies WeekSchedule),
      ),
    )
    const { user } = renderPage()

    expect(await screen.findByText("Couldn't load your shifts. Please try again.")).toBeInTheDocument()

    fail = false
    await user.click(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByRole('heading', { name: 'Week of Sep 21' })).toBeInTheDocument()
  })

  it('has no header action', async () => {
    handleWeeks({})
    renderPage()
    await screen.findByRole('heading', { name: 'Week of Sep 21' })

    expect(screen.getByRole('heading', { name: 'My Shifts' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /create|add/i })).not.toBeInTheDocument()
  })

  it('opens shift details as a read-only view with no action buttons', async () => {
    handleWeeks({ '2026-09-21': [closing] })
    const { user } = renderPage()
    await screen.findByRole('heading', { name: 'Week of Sep 21' })

    await user.click(within(day('Wed, Sep 23')).getByRole('button'))

    const dialog = screen.getByRole('dialog', { name: 'Shift details' })
    expect(within(dialog).getByText('Jordan Lee')).toBeInTheDocument()
    expect(within(dialog).queryByRole('button')).not.toBeInTheDocument()
  })

  it('closes shift details on a backdrop click without changing the shown week', async () => {
    handleWeeks({ '2026-09-21': [closing] })
    const { user } = renderPage()
    await screen.findByRole('heading', { name: 'Week of Sep 21' })
    await user.click(within(day('Wed, Sep 23')).getByRole('button'))
    const dialog = screen.getByRole('dialog', { name: 'Shift details' })

    // Backdrop clicks land on the <dialog> element itself.
    await user.click(dialog)

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Week of Sep 21' })).toBeInTheDocument()
  })
})
