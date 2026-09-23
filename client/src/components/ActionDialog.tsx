import { useId, type ReactNode } from 'react'
import { Modal } from './Modal'
import './ActionDialog.css'

// 'confirm' for ordinary confirmations; 'delete' styles the action as
// destructive (deleting, deactivating, discarding).
export type ActionDialogVariant = 'confirm' | 'delete'

interface ActionDialogProps {
  open: boolean
  title: string
  eyebrow?: string
  // The message: what will happen if the user confirms.
  children: ReactNode
  variant?: ActionDialogVariant
  confirmLabel: string
  // Shown on the confirm button while the action is in flight, e.g. "Deleting…".
  pendingLabel?: string
  cancelLabel?: string
  // While true, both buttons are disabled and Escape/backdrop clicks are ignored.
  pending?: boolean
  error?: string | null
  onConfirm: () => void
  onCancel: () => void
}

// An alert dialog asking the user to confirm an action. It only presents the
// choice — the caller owns the action itself, its pending state and its error,
// so the same dialog works for any confirmation or destructive action.
export function ActionDialog({
  open,
  title,
  eyebrow,
  children,
  variant = 'confirm',
  confirmLabel,
  pendingLabel = confirmLabel,
  cancelLabel = 'Cancel',
  pending = false,
  error,
  onConfirm,
  onCancel,
}: ActionDialogProps) {
  const descriptionId = useId()

  return (
    <Modal
      open={open}
      onClose={onCancel}
      title={title}
      eyebrow={eyebrow}
      dismissible={!pending}
      role="alertdialog"
      describedBy={descriptionId}
    >
      <div className="action-dialog">
        <div id={descriptionId} className="action-dialog__description">
          {children}
        </div>

        {error && (
          <p className="action-dialog__error" role="alert">
            {error}
          </p>
        )}

        <div className="action-dialog__actions">
          {/* Focused on open, so a stray Enter can't trigger the action. */}
          <button type="button" className="action-dialog__cancel" onClick={onCancel} disabled={pending} autoFocus>
            {cancelLabel}
          </button>
          <button
            type="button"
            className={`action-dialog__confirm action-dialog__confirm--${variant}`}
            onClick={onConfirm}
            disabled={pending}
          >
            {pending ? pendingLabel : confirmLabel}
          </button>
        </div>
      </div>
    </Modal>
  )
}
