import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it, vi } from 'vitest'
import type { Shift } from '../../../api/shifts'
import type { StaffMember } from '../../../api/staff'
import { AuthContext, type AuthContextValue } from '../../../auth/AuthContext'
import { apiUrl, server } from '../../../test/server'
import { ShiftDetailsModal } from './ShiftDetailsModal'

const jordan: StaffMember = {
  id: 1,
  name: 'Jordan Lee',
  email: 'jordan@example.com',
  role: 'Server',
  phoneNumber: '+14165550101',
  isActive: true,
  isAdmin: false,
}

const future: Shift = {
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

const assignedFuture: Shift = {
  ...future,
  id: 11,
  assignedStaffId: 1,
  assignedStaffName: 'Jordan Lee',
  status: 'Assigned',
}

const past: Shift = { ...future, id: 12, date: '2020-01-07' }

function authValue(roles: string[]): AuthContextValue {
  return {
    user: { email: 'admin@example.com', staffName: 'Admin', roles },
    login: vi.fn(),
    logout: vi.fn(),
  }
}

function renderModal(shift: Shift, roles: string[] = ['Admin']) {
  const user = userEvent.setup()
  const onEdit = vi.fn()
  const onDeleteRequested = vi.fn()
  const onChanged = vi.fn()
  render(
    <AuthContext.Provider value={authValue(roles)}>
      <ShiftDetailsModal shift={shift} onEdit={onEdit} onDeleteRequested={onDeleteRequested} onChanged={onChanged} />
    </AuthContext.Provider>,
  )
  return { user, onEdit, onDeleteRequested, onChanged }
}

function handleStaffList() {
  server.use(
    http.get(apiUrl('/api/staff'), ({ request }) => {
      const role = new URL(request.url).searchParams.get('role')
      return HttpResponse.json([jordan].filter((member) => member.role === role))
    }),
  )
}

describe('ShiftDetailsModal', () => {
  it("shows the shift's details", () => {
    renderModal(assignedFuture)

    expect(screen.getByText('Server')).toBeInTheDocument()
    expect(screen.getByText('Jordan Lee')).toBeInTheDocument()
    expect(screen.getByText(/6:00 PM – 2:00 AM/)).toBeInTheDocument()
  })

  it('shows admin actions for a future shift', () => {
    renderModal(future)

    expect(screen.getByRole('button', { name: 'Edit' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Assign' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Delete' })).toBeInTheDocument()
  })

  it('shows Unassign instead of Assign once a shift has an assignee', () => {
    renderModal(assignedFuture)

    expect(screen.getByRole('button', { name: 'Unassign' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Assign' })).not.toBeInTheDocument()
  })

  it('hides every admin action for a past shift', () => {
    renderModal(past)

    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Assign' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument()
  })

  it('hides every admin action for a non-admin', () => {
    renderModal(future, ['Employee'])

    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('calls onEdit with the shift', async () => {
    const { user, onEdit } = renderModal(future)

    await user.click(screen.getByRole('button', { name: 'Edit' }))

    expect(onEdit).toHaveBeenCalledWith(future)
  })

  it('calls onDeleteRequested with the shift', async () => {
    const { user, onDeleteRequested } = renderModal(future)

    await user.click(screen.getByRole('button', { name: 'Delete' }))

    expect(onDeleteRequested).toHaveBeenCalledWith(future)
  })

  it('assigns a shift through the inline picker', async () => {
    handleStaffList()
    server.use(
      http.post(apiUrl('/api/shifts/10/assign'), async ({ request }) => {
        expect(await request.json()).toEqual({ staffId: 1 })
        return HttpResponse.json(assignedFuture)
      }),
    )
    const { user, onChanged } = renderModal(future)

    await user.click(screen.getByRole('button', { name: 'Assign' }))
    await waitFor(() => expect(screen.getByLabelText('Assign to')).toBeEnabled())
    await user.selectOptions(screen.getByLabelText('Assign to'), 'Jordan Lee')
    await user.click(screen.getByRole('button', { name: 'Assign' }))

    await waitFor(() => expect(onChanged).toHaveBeenCalledWith(assignedFuture))
  })

  it('shows an error and keeps the picker open when assigning fails', async () => {
    handleStaffList()
    server.use(
      http.post(apiUrl('/api/shifts/10/assign'), () =>
        HttpResponse.json({ error: 'Jordan Lee already has a shift that overlaps this time.' }, { status: 409 }),
      ),
    )
    const { user, onChanged } = renderModal(future)

    await user.click(screen.getByRole('button', { name: 'Assign' }))
    await waitFor(() => expect(screen.getByLabelText('Assign to')).toBeEnabled())
    await user.selectOptions(screen.getByLabelText('Assign to'), 'Jordan Lee')
    await user.click(screen.getByRole('button', { name: 'Assign' }))

    expect(await screen.findByText('Jordan Lee already has a shift that overlaps this time.')).toBeInTheDocument()
    expect(onChanged).not.toHaveBeenCalled()
  })

  it('unassigns a shift', async () => {
    server.use(http.post(apiUrl('/api/shifts/11/unassign'), () => HttpResponse.json(future)))
    const { user, onChanged } = renderModal(assignedFuture)

    await user.click(screen.getByRole('button', { name: 'Unassign' }))

    await waitFor(() => expect(onChanged).toHaveBeenCalledWith(future))
  })
})
