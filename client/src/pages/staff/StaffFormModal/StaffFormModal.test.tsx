import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it, vi } from 'vitest'
import type { StaffMember } from '../../../api/staff'
import { apiUrl, server } from '../../../test/server'
import { StaffFormModal } from './StaffFormModal'

const existing: StaffMember = {
  id: 7,
  name: 'Jordan Lee',
  email: 'jordan@example.com',
  role: 'Server',
  phoneNumber: '+14165550101',
  isActive: true,
  isAdmin: false,
}

function renderModal(staff?: StaffMember) {
  const user = userEvent.setup()
  const onClose = vi.fn()
  const onSuccess = vi.fn()
  render(<StaffFormModal staff={staff} open onClose={onClose} onSuccess={onSuccess} />)
  return { user, onClose, onSuccess }
}

describe('StaffFormModal', () => {
  it('titles itself "Add staff member" under "New hire" and shows a blank form when no staff is given', () => {
    renderModal()

    expect(screen.getByRole('dialog', { name: 'Add staff member' })).toBeInTheDocument()
    expect(screen.getByText('New hire')).toBeInTheDocument()
    expect(screen.getByLabelText('Full name')).toHaveValue('')
  })

  it('titles itself "Edit staff member" under "Roster" and prefills the form when a staff member is given', () => {
    renderModal(existing)

    expect(screen.getByRole('dialog', { name: 'Edit staff member' })).toBeInTheDocument()
    expect(screen.getByText('Roster')).toBeInTheDocument()
    expect(screen.getByLabelText('Full name')).toHaveValue('Jordan Lee')
  })

  it('calls onClose when the form is cancelled', async () => {
    const { user, onClose } = renderModal()

    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(onClose).toHaveBeenCalledOnce()
  })

  it('calls onSuccess once the form saves', async () => {
    server.use(http.post(apiUrl('/api/staff'), () => HttpResponse.json(existing, { status: 201 })))
    const { user, onSuccess } = renderModal()

    await user.type(screen.getByLabelText('Full name'), 'Jordan Lee')
    await user.selectOptions(screen.getByLabelText('Role'), 'Server')
    await user.type(screen.getByLabelText('Phone'), '(416) 555-0101')
    await user.type(screen.getByLabelText('Email'), 'jordan@example.com')
    await user.type(screen.getByLabelText('Temporary password'), 'Welcome1!')
    await user.click(screen.getByRole('button', { name: 'Add staff member' }))

    await waitFor(() => expect(onSuccess).toHaveBeenCalledWith(existing))
  })
})
