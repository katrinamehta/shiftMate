import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Modal } from './Modal'

function renderModal({ open = true, dismissible }: { open?: boolean; dismissible?: boolean } = {}) {
  const user = userEvent.setup()
  const onClose = vi.fn()
  render(
    <Modal open={open} onClose={onClose} title="Add staff member" eyebrow="New hire" dismissible={dismissible}>
      <button type="button">Inside</button>
    </Modal>,
  )
  return { user, onClose }
}

describe('Modal', () => {
  it('renders nothing while closed', () => {
    renderModal({ open: false })

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Inside' })).not.toBeInTheDocument()
  })

  it('opens as a dialog labelled by its title, with its children', () => {
    renderModal()

    const dialog = screen.getByRole('dialog', { name: 'Add staff member' })
    expect(dialog).toHaveAttribute('open')
    expect(screen.getByText('New hire')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Inside' })).toBeInTheDocument()
  })

  it('closes when the backdrop is clicked', async () => {
    const { user, onClose } = renderModal()

    await user.click(screen.getByRole('dialog'))

    expect(onClose).toHaveBeenCalledTimes(1)
  })

  // jsdom has no native Escape handling, so dispatch the cancel event it would fire.
  const pressEscape = () => fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }))

  it('lets Escape close it by default', () => {
    renderModal()

    expect(pressEscape()).toBe(true)
  })

  it('ignores Escape and backdrop clicks when not dismissible', async () => {
    const { user, onClose } = renderModal({ dismissible: false })

    expect(pressEscape()).toBe(false)
    await user.click(screen.getByRole('dialog'))

    expect(onClose).not.toHaveBeenCalled()
    expect(screen.getByRole('dialog')).toHaveAttribute('open')
  })

  it('does not close when content inside it is clicked', async () => {
    const { user, onClose } = renderModal()

    await user.click(screen.getByRole('button', { name: 'Inside' }))

    expect(onClose).not.toHaveBeenCalled()
  })

  it('can present as an alert dialog described by an element inside it', () => {
    render(
      <Modal open onClose={vi.fn()} title="Discard changes" role="alertdialog" describedBy="discard-message">
        <p id="discard-message">Unsaved edits will be lost.</p>
      </Modal>,
    )

    const dialog = screen.getByRole('alertdialog', { name: 'Discard changes' })
    expect(dialog).toHaveAccessibleDescription('Unsaved edits will be lost.')
  })
})
