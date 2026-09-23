import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it, vi } from 'vitest'
import type { Shift } from '../../../api/shifts'
import { apiUrl, server } from '../../../test/server'
import { ShiftFormModal } from './ShiftFormModal'

const existing: Shift = {
  id: 10,
  date: '2030-01-07',
  startTime: '18:00',
  endTime: '02:00',
  endsNextDay: true,
  role: 'Server',
  assignedStaffId: null,
  assignedStaffName: null,
  status: 'Unassigned',
}

function renderModal(shift?: Shift) {
  const user = userEvent.setup()
  const onClose = vi.fn()
  const onSuccess = vi.fn()
  render(<ShiftFormModal shift={shift} open onClose={onClose} onSuccess={onSuccess} />)
  return { user, onClose, onSuccess }
}

describe('ShiftFormModal', () => {
  it('titles itself "Create shift" and shows a blank form when no shift is given', () => {
    renderModal()

    expect(screen.getByRole('dialog', { name: 'Create shift' })).toBeInTheDocument()
    expect(screen.getByLabelText('Date')).toHaveValue('')
  })

  it('titles itself "Edit shift" and prefills the form when a shift is given', () => {
    renderModal(existing)

    expect(screen.getByRole('dialog', { name: 'Edit shift' })).toBeInTheDocument()
    expect(screen.getByLabelText('Date')).toHaveValue('2030-01-07')
  })

  it('calls onClose when the form is cancelled', async () => {
    const { user, onClose } = renderModal()

    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(onClose).toHaveBeenCalledOnce()
  })

  it('calls onSuccess once the form saves', async () => {
    server.use(
      http.post(apiUrl('/api/shifts'), () => HttpResponse.json(existing, { status: 201 })),
    )
    const { user, onSuccess } = renderModal()

    await user.type(screen.getByLabelText('Date'), '2030-01-07')
    await user.type(screen.getByLabelText('Start'), '18:00')
    await user.type(screen.getByLabelText('End'), '02:00')
    await user.selectOptions(screen.getByLabelText('Role'), 'Server')
    await user.click(screen.getByRole('button', { name: 'Create shift' }))

    await waitFor(() => expect(onSuccess).toHaveBeenCalledWith(existing))
  })
})
