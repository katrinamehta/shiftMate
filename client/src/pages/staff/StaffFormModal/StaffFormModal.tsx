import { useState } from 'react'
import type { StaffMember } from '../../../api/staff'
import { Modal } from '../../../components/Modal'
import { StaffForm } from '../StaffForm/StaffForm'

interface StaffFormModalProps {
  // undefined/null adds a new staff member; a StaffMember edits that one.
  staff?: StaffMember | null
  open: boolean
  onClose: () => void
  onSuccess: (staff: StaffMember) => void
}

export function StaffFormModal({ staff, open, onClose, onSuccess }: StaffFormModalProps) {
  const [isPending, setIsPending] = useState(false)

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={staff ? 'Edit staff member' : 'Add staff member'}
      eyebrow={staff ? 'Roster' : 'New hire'}
      dismissible={!isPending}
    >
      <StaffForm
        staff={staff ?? undefined}
        onSuccess={onSuccess}
        onCancel={onClose}
        onPendingChange={setIsPending}
      />
    </Modal>
  )
}
