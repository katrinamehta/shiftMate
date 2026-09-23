import type { Shift } from '../../../api/shifts'
import { Modal } from '../../../components/Modal'
import { ShiftDetailsModal } from '../ShiftDetailsModal/ShiftDetailsModal'

interface ShiftDetailsDialogProps {
  shift: Shift | null
  onClose: () => void
  onEdit: (shift: Shift) => void
  onDeleteRequested: (shift: Shift) => void
  onChanged: (shift: Shift) => void
}

export function ShiftDetailsDialog({ shift, onClose, onEdit, onDeleteRequested, onChanged }: ShiftDetailsDialogProps) {
  return (
    <Modal open={shift !== null} onClose={onClose} title="Shift details" eyebrow="Schedule">
      {shift && (
        <ShiftDetailsModal shift={shift} onEdit={onEdit} onDeleteRequested={onDeleteRequested} onChanged={onChanged} />
      )}
    </Modal>
  )
}
