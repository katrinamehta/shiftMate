import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it, vi } from 'vitest'
import type { StaffMember } from '../../../api/staff'
import { apiUrl, server } from '../../../test/server'
import { DeactivateStaffDialog } from './DeactivateStaffDialog'

const member: StaffMember = {
  id: 7,
  name: 'Jordan Lee',
  email: 'jordan@example.com',
  role: 'Server',
  phoneNumber: '+14165550101',
  isActive: true,
  isAdmin: false,
}

const otherMember: StaffMember = { ...member, id: 8, name: 'Sam Rivera' }

function renderDialog(currentMember: StaffMember | null) {
  const user = userEvent.setup()
  const onCancel = vi.fn()
  const onDeactivated = vi.fn()
  const view = render(<DeactivateStaffDialog member={currentMember} onCancel={onCancel} onDeactivated={onDeactivated} />)
  return { user, onCancel, onDeactivated, rerender: view.rerender }
}

function handleDeactivate(respond: () => Response | Promise<Response>) {
  const requests: string[] = []
  server.use(
    http.post(apiUrl('/api/staff/:id/deactivate'), ({ params }) => {
      requests.push(String(params.id))
      return respond()
    }),
  )
  return { requests }
}

describe('DeactivateStaffDialog', () => {
  it('renders nothing when no staff member is given', () => {
    renderDialog(null)

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })

  it('names the staff member and confirms deactivation, calling onDeactivated on success', async () => {
    const { requests } = handleDeactivate(() => HttpResponse.json({ ...member, isActive: false }))
    const { user, onDeactivated } = renderDialog(member)

    const dialog = screen.getByRole('alertdialog', { name: 'Deactivate staff member' })
    expect(dialog).toHaveAccessibleDescription(expect.stringContaining('Jordan Lee will no longer be able to sign in'))

    await user.click(screen.getByRole('button', { name: 'Deactivate' }))

    await waitFor(() => expect(onDeactivated).toHaveBeenCalledOnce())
    expect(requests).toEqual(['7'])
  })

  it('shows an error and does not call onDeactivated when the request fails', async () => {
    handleDeactivate(() => HttpResponse.json({ error: 'DbUpdateException' }, { status: 500 }))
    const { user, onDeactivated } = renderDialog(member)

    await user.click(screen.getByRole('button', { name: 'Deactivate' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      "Couldn't deactivate this staff member. Please try again.",
    )
    expect(onDeactivated).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Deactivate' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeEnabled()
  })

  it('cancels without calling the API', async () => {
    const { requests } = handleDeactivate(() => HttpResponse.json({ ...member, isActive: false }))
    const { user, onCancel, onDeactivated } = renderDialog(member)

    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(onCancel).toHaveBeenCalledOnce()
    expect(onDeactivated).not.toHaveBeenCalled()
    expect(requests).toEqual([])
  })

  it('clears a previous error after cancelling, so reopening for another staff member starts clean', async () => {
    handleDeactivate(() => HttpResponse.json({ error: 'DbUpdateException' }, { status: 500 }))
    const { user, onCancel, rerender } = renderDialog(member)

    await user.click(screen.getByRole('button', { name: 'Deactivate' }))
    expect(await screen.findByRole('alert')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onCancel).toHaveBeenCalledOnce()

    rerender(<DeactivateStaffDialog member={otherMember} onCancel={onCancel} onDeactivated={vi.fn()} />)

    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
