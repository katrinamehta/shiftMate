import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { Shift, WeekSchedule } from '../api/shifts'
import { WeekGrid } from './WeekGrid'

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

const day = (name: string) => screen.getByRole('listitem', { name })

describe('WeekGrid', () => {
  it('lays out all seven days of the week, in order, from the week start', () => {
    render(<WeekGrid schedule={{ weekStart: '2026-09-21', shifts: [] } satisfies WeekSchedule} />)

    expect(
      screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent),
    ).toEqual(['Mon, Sep 21', 'Tue, Sep 22', 'Wed, Sep 23', 'Thu, Sep 24', 'Fri, Sep 25', 'Sat, Sep 26', 'Sun, Sep 27'])
  })

  it('groups shifts under the day they fall on', () => {
    render(
      <WeekGrid schedule={{ weekStart: '2026-09-21', shifts: [closing, prep] } satisfies WeekSchedule} />,
    )

    expect(within(day('Wed, Sep 23')).getByText('Jordan Lee')).toBeInTheDocument()
    expect(within(day('Fri, Sep 25')).getByText('Unassigned')).toBeInTheDocument()
  })

  it("shows a day with no shifts as empty, rather than an empty shift list", () => {
    render(<WeekGrid schedule={{ weekStart: '2026-09-21', shifts: [prep] } satisfies WeekSchedule} />)

    const monday = day('Mon, Sep 21')
    expect(within(monday).getByText('No shifts')).toBeInTheDocument()
    expect(within(monday).queryByRole('list')).not.toBeInTheDocument()
  })
})
