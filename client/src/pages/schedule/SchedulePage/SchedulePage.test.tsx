import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Shift, WeekSchedule } from '../../../api/shifts'
import { AuthContext, type AuthContextValue } from '../../../auth/AuthContext'
import { apiUrl, server } from '../../../test/server'
import { SchedulePage } from './SchedulePage'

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
  assignedStaffId: null,
  assignedStaffName: null,
  status: 'Unassigned',
}

// /schedule is Admin-only at the route level (see client/src/router.tsx), so
// every real visitor here is an Admin.
const admin: AuthContextValue = {
  user: { email: 'admin@example.com', staffName: 'Admin', roles: ['Admin'] },
  login: vi.fn(),
  logout: vi.fn(),
}

// Serves GET /api/shifts and records each weekStart asked for. The tests only
// ever send Mondays, so the server's snap-to-Monday isn't modelled; no
// weekStart means the current week.
function handleWeeks(weeks: Record<string, Shift[]>, current = '2026-09-21') {
  const requested: (string | null)[] = []
  server.use(
    http.get(apiUrl('/api/shifts'), ({ request }) => {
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
    <AuthContext.Provider value={admin}>
      <SchedulePage />
    </AuthContext.Provider>,
  )
  return { user }
}

const day = (name: string) => screen.getByRole('listitem', { name })

describe('SchedulePage', () => {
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
    expect(within(day('Fri, Sep 25')).getByText('Unassigned')).toBeInTheDocument()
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
    await user.click(screen.getByRole('button', { name: '‹ Prev week' }))
    expect(await screen.findByRole('heading', { name: 'Week of Sep 14' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'This week' }))
    expect(await screen.findByRole('heading', { name: 'Week of Sep 21' })).toBeInTheDocument()

    expect(requested).toEqual([null, '2026-09-28', '2026-09-21', '2026-09-14', null])
  })

  it('offers a retry when the schedule fails to load', async () => {
    let fail = true
    server.use(
      http.get(apiUrl('/api/shifts'), () =>
        fail
          ? new HttpResponse(null, { status: 500 })
          : HttpResponse.json({ weekStart: '2026-09-21', shifts: [] } satisfies WeekSchedule),
      ),
    )
    const { user } = renderPage()

    expect(await screen.findByText("Couldn't load the schedule. Please try again.")).toBeInTheDocument()

    fail = false
    await user.click(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByRole('heading', { name: 'Week of Sep 21' })).toBeInTheDocument()
  })

  it('opens the create form from the header', async () => {
    handleWeeks({})
    const { user } = renderPage()
    await screen.findByRole('heading', { name: 'Week of Sep 21' })

    await user.click(screen.getByRole('button', { name: 'Create shift' }))

    expect(screen.getByRole('dialog', { name: 'Create shift' })).toBeInTheDocument()
  })

  it('opens shift details when a card is clicked', async () => {
    handleWeeks({ '2026-09-21': [closing] })
    const { user } = renderPage()
    await screen.findByRole('heading', { name: 'Week of Sep 21' })

    await user.click(within(day('Wed, Sep 23')).getByRole('button'))

    const dialog = screen.getByRole('dialog', { name: 'Shift details' })
    expect(within(dialog).getByText('Jordan Lee')).toBeInTheDocument()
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

  it('opens the edit form prefilled from shift details, closing the details modal', async () => {
    handleWeeks({ '2026-09-21': [closing] })
    const { user } = renderPage()
    await screen.findByRole('heading', { name: 'Week of Sep 21' })
    await user.click(within(day('Wed, Sep 23')).getByRole('button'))
    const details = screen.getByRole('dialog', { name: 'Shift details' })

    await user.click(within(details).getByRole('button', { name: 'Edit' }))

    expect(screen.queryByRole('dialog', { name: 'Shift details' })).not.toBeInTheDocument()
    const editDialog = screen.getByRole('dialog', { name: 'Edit shift' })
    expect(within(editDialog).getByLabelText('Date')).toHaveValue('2026-09-23')
  })

  it('deletes a shift through the details modal, shows a notice, and refetches', async () => {
    const { requested } = handleWeeks({ '2026-09-21': [closing] })
    server.use(http.delete(apiUrl('/api/shifts/1'), () => new HttpResponse(null, { status: 204 })))
    const { user } = renderPage()
    await screen.findByRole('heading', { name: 'Week of Sep 21' })
    await user.click(within(day('Wed, Sep 23')).getByRole('button'))
    const details = screen.getByRole('dialog', { name: 'Shift details' })

    await user.click(within(details).getByRole('button', { name: 'Delete' }))
    const confirm = screen.getByRole('alertdialog', { name: 'Delete shift' })
    await user.click(within(confirm).getByRole('button', { name: 'Delete' }))

    expect(await screen.findByRole('status')).toHaveTextContent('Shift deleted.')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await waitFor(() => expect(requested.length).toBe(2))
  })

  it('keeps shift details open and refetches after assigning', async () => {
    const { requested } = handleWeeks({ '2026-09-21': [prep] })
    server.use(
      http.get(apiUrl('/api/staff'), () =>
        HttpResponse.json([
          {
            id: 3,
            name: 'Sam Rivera',
            email: 'sam@example.com',
            role: 'Cook',
            phoneNumber: '+14165550103',
            isActive: true,
            isAdmin: false,
          },
        ]),
      ),
    )
    server.use(
      http.post(apiUrl('/api/shifts/2/assign'), () =>
        HttpResponse.json({ ...prep, assignedStaffId: 3, assignedStaffName: 'Sam Rivera', status: 'Assigned' }),
      ),
    )
    const { user } = renderPage()
    await screen.findByRole('heading', { name: 'Week of Sep 21' })
    await user.click(within(day('Fri, Sep 25')).getByRole('button'))
    const details = screen.getByRole('dialog', { name: 'Shift details' })

    await user.click(within(details).getByRole('button', { name: 'Assign' }))
    await waitFor(() => expect(within(details).getByLabelText('Assign to')).toBeEnabled())
    await user.selectOptions(within(details).getByLabelText('Assign to'), 'Sam Rivera')
    await user.click(within(details).getByRole('button', { name: 'Assign' }))

    await waitFor(() => expect(within(details).getByText('Sam Rivera')).toBeInTheDocument())
    expect(screen.getByRole('dialog', { name: 'Shift details' })).toBeInTheDocument()
    await waitFor(() => expect(requested.length).toBe(2))
  })
})
