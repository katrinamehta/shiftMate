import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { Shift } from '../api/shifts'
import { ShiftCard } from './ShiftCard'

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

// ShiftCard renders an <li>, so it needs a list ancestor for its listitem role.
function renderCard(shift: Shift) {
  const user = userEvent.setup()
  const onSelect = vi.fn()
  render(
    <ul>
      <ShiftCard shift={shift} onSelect={onSelect} />
    </ul>,
  )
  return { user, onSelect }
}

describe('ShiftCard', () => {
  it('shows an assigned shift with its time range, role, and assignee', () => {
    renderCard(closing)

    const item = screen.getByRole('listitem')
    expect(item).toHaveClass('shift-card--assigned')
    expect(screen.getByText(/6:00 PM – 2:00 AM/)).toBeInTheDocument()
    expect(screen.getByText('Server')).toBeInTheDocument()
    expect(screen.getByText('Jordan Lee')).toBeInTheDocument()
    expect(screen.queryByText('Unassigned')).not.toBeInTheDocument()
  })

  it('flags a shift that ends the next day', () => {
    renderCard(closing)

    expect(screen.getByTitle('Ends the next day')).toBeInTheDocument()
  })

  it('does not flag a shift that ends the same day', () => {
    renderCard(prep)

    expect(screen.queryByTitle('Ends the next day')).not.toBeInTheDocument()
  })

  it('shows an unassigned shift without an assignee', () => {
    renderCard(prep)

    const item = screen.getByRole('listitem')
    expect(item).toHaveClass('shift-card--unassigned')
    expect(screen.getByText('Unassigned')).toBeInTheDocument()
    expect(screen.getByText('Cook')).toBeInTheDocument()
  })

  it('calls onSelect with the shift when clicked', async () => {
    const { user, onSelect } = renderCard(closing)

    await user.click(screen.getByRole('button'))

    expect(onSelect).toHaveBeenCalledWith(closing)
  })
})
