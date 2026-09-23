import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { Shift } from '../../../api/shifts'
import { AuthContext, type AuthContextValue } from '../../../auth/AuthContext'
import { ShiftDetailsDialog } from './ShiftDetailsDialog'

const assignedFuture: Shift = {
  id: 11,
  date: '2030-01-07',
  startTime: '18:00',
  endTime: '02:00',
  endsNextDay: true,
  role: 'Server',
  assignedStaffId: 1,
  assignedStaffName: 'Jordan Lee',
  status: 'Assigned',
}

const authValue: AuthContextValue = {
  user: { email: 'admin@example.com', staffName: 'Admin', roles: ['Admin'] },
  login: vi.fn(),
  logout: vi.fn(),
}

function renderDialog(shift: Shift | null) {
  const onClose = vi.fn()
  const onEdit = vi.fn()
  const onDeleteRequested = vi.fn()
  const onChanged = vi.fn()
  render(
    <AuthContext.Provider value={authValue}>
      <ShiftDetailsDialog
        shift={shift}
        onClose={onClose}
        onEdit={onEdit}
        onDeleteRequested={onDeleteRequested}
        onChanged={onChanged}
      />
    </AuthContext.Provider>,
  )
  return { onClose, onEdit, onDeleteRequested, onChanged }
}

describe('ShiftDetailsDialog', () => {
  it('renders nothing when no shift is given', () => {
    renderDialog(null)

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it("shows the shift's details under a \"Shift details\" title when a shift is given", () => {
    renderDialog(assignedFuture)

    expect(screen.getByRole('dialog', { name: 'Shift details' })).toBeInTheDocument()
    expect(screen.getByText('Jordan Lee')).toBeInTheDocument()
  })

  it('calls onClose on a backdrop click', async () => {
    const user = userEvent.setup()
    const { onClose } = renderDialog(assignedFuture)

    await user.click(screen.getByRole('dialog'))

    expect(onClose).toHaveBeenCalledOnce()
  })
})
