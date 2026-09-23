import { useState } from 'react'
import type { Shift } from '../../../api/shifts'
import { Modal } from '../../../components/Modal'
import { ShiftForm } from '../ShiftForm/ShiftForm'

interface ShiftFormModalProps {
  // undefined/null creates a new shift; a Shift edits that one.
  shift?: Shift | null
  open: boolean
  onClose: () => void
  onSuccess: (shift: Shift) => void
}

export function ShiftFormModal({ shift, open, onClose, onSuccess }: ShiftFormModalProps) {
  const [isPending, setIsPending] = useState(false)

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={shift ? 'Edit shift' : 'Create shift'}
      eyebrow="Schedule"
      dismissible={!isPending}
    >
      <ShiftForm shift={shift ?? undefined} onSuccess={onSuccess} onCancel={onClose} onPendingChange={setIsPending} />
    </Modal>
  )
}
