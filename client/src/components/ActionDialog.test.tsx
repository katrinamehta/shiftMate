import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ActionDialog } from './ActionDialog'

interface Props {
  open?: boolean
  pending?: boolean
  error?: string | null
}

function renderDialog({ open = true, pending, error }: Props = {}) {
  const user = userEvent.setup()
  const onConfirm = vi.fn()
  const onCancel = vi.fn()
  render(
    <ActionDialog
      open={open}
      title="Delete shift"
      eyebrow="Schedule"
      confirmLabel="Delete"
      pendingLabel="Deleting…"
      pending={pending}
      error={error}
      onConfirm={onConfirm}
      onCancel={onCancel}
    >
      <p>This shift will be removed from the schedule.</p>
    </ActionDialog>,
  )
  return { user, onConfirm, onCancel }
}

describe('ActionDialog', () => {
  it('renders nothing while closed', () => {
    renderDialog({ open: false })

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })

  it('opens as an alert dialog named by its title and described by its message', () => {
    renderDialog()

    const dialog = screen.getByRole('alertdialog', { name: 'Delete shift' })
    expect(dialog).toHaveAttribute('open')
    expect(dialog).toHaveAccessibleDescription('This shift will be removed from the schedule.')
    expect(screen.getByText('Schedule')).toBeInTheDocument()
  })

  it('focuses Cancel first so the action needs a deliberate choice', () => {
    renderDialog()

    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus()
  })

  it('calls onConfirm when the confirm button is clicked', async () => {
    const { user, onConfirm, onCancel } = renderDialog()

    await user.click(screen.getByRole('button', { name: 'Delete' }))

    expect(onConfirm).toHaveBeenCalledTimes(1)
    expect(onCancel).not.toHaveBeenCalled()
  })

  it('calls onCancel from the Cancel button', async () => {
    const { user, onCancel, onConfirm } = renderDialog()

    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('calls onCancel when the backdrop is clicked', async () => {
    const { user, onCancel } = renderDialog()

    // Backdrop clicks land on the <dialog> element itself.
    await user.click(screen.getByRole('alertdialog'))

    expect(onCancel).toHaveBeenCalledTimes(1)
  })

  it('disables both buttons and ignores the backdrop while pending', async () => {
    const { user, onCancel } = renderDialog({ pending: true })

    expect(screen.getByRole('button', { name: 'Deleting…' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled()

    await user.click(screen.getByRole('alertdialog'))
    expect(onCancel).not.toHaveBeenCalled()
    expect(screen.getByRole('alertdialog')).toBeInTheDocument()
  })

  it('styles the action as an ordinary confirmation by default', () => {
    renderDialog()

    expect(screen.getByRole('button', { name: 'Delete' })).toHaveClass('action-dialog__confirm--confirm')
  })

  it('styles the action as destructive for the delete variant', () => {
    render(
      <ActionDialog open title="Remove shift" variant="delete" confirmLabel="Remove" onConfirm={vi.fn()} onCancel={vi.fn()}>
        <p>This can't be undone.</p>
      </ActionDialog>,
    )

    expect(screen.getByRole('button', { name: 'Remove' })).toHaveClass('action-dialog__confirm--delete')
  })

  it('shows an error as an alert', () => {
    renderDialog({ error: 'Something went wrong.' })

    expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong.')
  })
})
