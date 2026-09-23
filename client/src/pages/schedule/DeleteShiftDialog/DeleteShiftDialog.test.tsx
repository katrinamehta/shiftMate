import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it, vi } from 'vitest'
import type { Shift } from '../../../api/shifts'
import { apiUrl, server } from '../../../test/server'
import { DeleteShiftDialog } from './DeleteShiftDialog'

const shift: Shift = {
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

const otherShift: Shift = { ...shift, id: 11 }

function renderDialog(currentShift: Shift | null) {
  const user = userEvent.setup()
  const onCancel = vi.fn()
  const onDeleted = vi.fn()
  const view = render(<DeleteShiftDialog shift={currentShift} onCancel={onCancel} onDeleted={onDeleted} />)
  return { user, onCancel, onDeleted, rerender: view.rerender }
}

function handleDelete(respond: () => Response | Promise<Response>) {
  const requests: string[] = []
  server.use(
    http.delete(apiUrl('/api/shifts/:id'), ({ params }) => {
      requests.push(String(params.id))
      return respond()
    }),
  )
  return { requests }
}

describe('DeleteShiftDialog', () => {
  it('renders nothing when no shift is given', () => {
    renderDialog(null)

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })

  it('confirms deletion and calls onDeleted on success', async () => {
    const { requests } = handleDelete(() => new HttpResponse(null, { status: 204 }))
    const { user, onDeleted } = renderDialog(shift)

    expect(screen.getByRole('alertdialog', { name: 'Delete shift' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Delete' }))

    await waitFor(() => expect(onDeleted).toHaveBeenCalledOnce())
    expect(requests).toEqual(['10'])
  })

  it('shows an error and does not call onDeleted when the request fails', async () => {
    handleDelete(() => HttpResponse.json({ error: 'DbUpdateException' }, { status: 500 }))
    const { user, onDeleted } = renderDialog(shift)

    await user.click(screen.getByRole('button', { name: 'Delete' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      "Couldn't delete this shift. Please try again.",
    )
    expect(onDeleted).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Delete' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeEnabled()
  })

  it('cancels without calling the API', async () => {
    const { requests } = handleDelete(() => new HttpResponse(null, { status: 204 }))
    const { user, onCancel, onDeleted } = renderDialog(shift)

    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(onCancel).toHaveBeenCalledOnce()
    expect(onDeleted).not.toHaveBeenCalled()
    expect(requests).toEqual([])
  })

  it('clears a previous error after cancelling, so reopening for another shift starts clean', async () => {
    handleDelete(() => HttpResponse.json({ error: 'DbUpdateException' }, { status: 500 }))
    const { user, onCancel, rerender } = renderDialog(shift)

    await user.click(screen.getByRole('button', { name: 'Delete' }))
    expect(await screen.findByRole('alert')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onCancel).toHaveBeenCalledOnce()

    rerender(<DeleteShiftDialog shift={otherShift} onCancel={onCancel} onDeleted={vi.fn()} />)

    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
