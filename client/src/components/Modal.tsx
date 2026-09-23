import { useEffect, useId, useRef, type ReactNode } from 'react'
import './Modal.css'

interface ModalProps {
  open: boolean
  onClose: () => void
  title: string
  eyebrow?: string
  // When false, Escape and backdrop clicks are ignored — e.g. while a save is in
  // flight, so the user can't abandon it. Closing via onClose still works.
  dismissible?: boolean
  // 'alertdialog' for confirmations that interrupt the user (see ActionDialog).
  role?: 'dialog' | 'alertdialog'
  // Id of the element holding the dialog's message, announced with its title.
  describedBy?: string
  children: ReactNode
}

// Children are unmounted while closed, so forms inside start fresh on each open.
export function Modal({ open, ...props }: ModalProps) {
  if (!open) return null
  return <ModalDialog {...props} />
}

function ModalDialog({
  onClose,
  title,
  eyebrow,
  dismissible = true,
  role,
  describedBy,
  children,
}: Omit<ModalProps, 'open'>) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  // showModal() gives focus trapping, Escape-to-close and an inert page behind.
  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  return (
    <dialog
      ref={dialogRef}
      className="modal"
      role={role === 'alertdialog' ? role : undefined}
      aria-labelledby={titleId}
      aria-describedby={describedBy}
      onClose={onClose}
      onCancel={(e) => {
        // Fired by Escape; preventing it keeps the dialog open.
        if (!dismissible) e.preventDefault()
      }}
      onClick={(e) => {
        // Clicks on the ::backdrop land on the dialog element itself.
        if (e.target === e.currentTarget && dismissible) dialogRef.current?.close()
      }}
    >
      <div className="modal__body">
        <header className="modal__header">
          {eyebrow && <p className="modal__eyebrow">{eyebrow}</p>}
          <h2 id={titleId} className="modal__title">
            {title}
          </h2>
        </header>
        {children}
      </div>
    </dialog>
  )
}
