import { useState } from 'react'
import { userFacingErrorMessage } from '../../../api/client'
import { deactivateStaff, type StaffMember } from '../../../api/staff'
import { ActionDialog } from '../../../components/ActionDialog'

const DEACTIVATE_FAILED_MESSAGE = "Couldn't deactivate this staff member. Please try again."

interface DeactivateStaffDialogProps {
  member: StaffMember | null
  onCancel: () => void
  onDeactivated: () => void
}

export function DeactivateStaffDialog({ member, onCancel, onDeactivated }: DeactivateStaffDialogProps) {
  const [isDeactivating, setIsDeactivating] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Mirrors the original closeDeactivate's reset, now that error is local state.
  const handleCancel = () => {
    setError(null)
    onCancel()
  }

  const confirmDeactivate = async () => {
    if (!member) return
    setError(null)
    setIsDeactivating(true)
    try {
      await deactivateStaff(member.id)
      onDeactivated()
    } catch (err) {
      setError(userFacingErrorMessage(err, DEACTIVATE_FAILED_MESSAGE))
    } finally {
      setIsDeactivating(false)
    }
  }

  return (
    <ActionDialog
      open={member !== null}
      title="Deactivate staff member"
      eyebrow="Roster"
      variant="delete"
      confirmLabel="Deactivate"
      pendingLabel="Deactivating…"
      pending={isDeactivating}
      error={error}
      onConfirm={confirmDeactivate}
      onCancel={handleCancel}
    >
      <p>
        <strong>{member?.name}</strong> will no longer be able to sign in, and will be removed from any
        upcoming shifts. Their past shifts are kept.
      </p>
    </ActionDialog>
  )
}
