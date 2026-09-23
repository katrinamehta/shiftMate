import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import type { Shift, WeekSchedule } from '../api/shifts'
import { apiUrl, server } from '../test/server'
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
  render(<SchedulePage />)
  return { user }
}

const day = (name: string) => screen.getByRole('listitem', { name })

describe('SchedulePage', () => {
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
})
