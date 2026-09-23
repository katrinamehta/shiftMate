import { useState } from 'react'
import { userFacingErrorMessage } from '../../../api/client'
import { deleteShift, type Shift } from '../../../api/shifts'
import { ActionDialog } from '../../../components/ActionDialog'
import { formatDayHeading, formatTime } from '../../../lib/dates'

const DELETE_FAILED_MESSAGE = "Couldn't delete this shift. Please try again."

interface DeleteShiftDialogProps {
  shift: Shift | null
  onCancel: () => void
  onDeleted: () => void
}

export function DeleteShiftDialog({ shift, onCancel, onDeleted }: DeleteShiftDialogProps) {
  const [isDeleting, setIsDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Mirrors the original closeDelete's reset, now that error is local state.
  const handleCancel = () => {
    setError(null)
    onCancel()
  }

  const confirmDelete = async () => {
    if (!shift) return
    setError(null)
    setIsDeleting(true)
    try {
      await deleteShift(shift.id)
      onDeleted()
    } catch (err) {
      setError(userFacingErrorMessage(err, DELETE_FAILED_MESSAGE))
    } finally {
      setIsDeleting(false)
    }
  }

  return (
    <ActionDialog
      open={shift !== null}
      title="Delete shift"
      eyebrow="Schedule"
      variant="delete"
      confirmLabel="Delete"
      pendingLabel="Deleting…"
      pending={isDeleting}
      error={error}
      onConfirm={confirmDelete}
      onCancel={handleCancel}
    >
      {shift && (
        <p>
          The shift on <strong>{formatDayHeading(shift.date)}</strong> from{' '}
          <strong>
            {formatTime(shift.startTime)} – {formatTime(shift.endTime)}
          </strong>{' '}
          will be permanently removed.
        </p>
      )}
    </ActionDialog>
  )
}
