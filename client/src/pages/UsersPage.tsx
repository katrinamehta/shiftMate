import { useState } from 'react'
import { userFacingErrorMessage } from '../api/client'
import { deactivateStaff, type StaffMember } from '../api/staff'
import { ActionDialog } from '../components/ActionDialog'
import { Modal } from '../components/Modal'
import { StaffForm } from './StaffForm'
import { StaffTable } from './StaffTable'
import './UsersPage.css'

const DEACTIVATE_FAILED_MESSAGE = "Couldn't deactivate this staff member. Please try again."

export function UsersPage() {
  const [isAddOpen, setIsAddOpen] = useState(false)
  const [isCreating, setIsCreating] = useState(false)
  const [editing, setEditing] = useState<StaffMember | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [deactivating, setDeactivating] = useState<StaffMember | null>(null)
  const [isDeactivating, setIsDeactivating] = useState(false)
  const [deactivateError, setDeactivateError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  // Bumped after a create, edit or deactivation so the table refetches.
  const [refreshKey, setRefreshKey] = useState(0)

  const handleCreated = (member: StaffMember) => {
    setIsAddOpen(false)
    setNotice(`${member.name} was added to the roster.`)
    setRefreshKey((key) => key + 1)
  }

  const handleUpdated = (member: StaffMember) => {
    setEditing(null)
    setNotice(`${member.name} was updated.`)
    setRefreshKey((key) => key + 1)
  }

  const openEdit = (member: StaffMember) => {
    setNotice(null)
    setEditing(member)
  }

  const openDeactivate = (member: StaffMember) => {
    setNotice(null)
    setDeactivateError(null)
    setDeactivating(member)
  }

  const closeDeactivate = () => {
    setDeactivating(null)
    setDeactivateError(null)
  }

  const confirmDeactivate = async () => {
    if (!deactivating) return
    setDeactivateError(null)
    setIsDeactivating(true)
    try {
      const member = await deactivateStaff(deactivating.id)
      setDeactivating(null)
      setNotice(`${member.name} was deactivated.`)
      setRefreshKey((key) => key + 1)
    } catch (err) {
      setDeactivateError(userFacingErrorMessage(err, DEACTIVATE_FAILED_MESSAGE))
    } finally {
      setIsDeactivating(false)
    }
  }

  return (
    <section className="staff">
      <header className="staff__header">
        <div className="staff__heading">
          <p className="staff__eyebrow">Back of house</p>
          <h1 className="staff__title">Staff</h1>
        </div>
        <button
          type="button"
          className="staff__add"
          onClick={() => {
            setNotice(null)
            setIsAddOpen(true)
          }}
        >
          Add staff
        </button>
      </header>

      <Modal
        open={isAddOpen}
        onClose={() => setIsAddOpen(false)}
        title="Add staff member"
        eyebrow="New hire"
        dismissible={!isCreating}
      >
        <StaffForm
          onSuccess={handleCreated}
          onCancel={() => setIsAddOpen(false)}
          onPendingChange={setIsCreating}
        />
      </Modal>

      <Modal
        open={editing !== null}
        onClose={() => setEditing(null)}
        title="Edit staff member"
        eyebrow="Roster"
        dismissible={!isSaving}
      >
        {editing && (
          <StaffForm
            staff={editing}
            onSuccess={handleUpdated}
            onCancel={() => setEditing(null)}
            onPendingChange={setIsSaving}
          />
        )}
      </Modal>

      <ActionDialog
        open={deactivating !== null}
        title="Deactivate staff member"
        eyebrow="Roster"
        variant="delete"
        confirmLabel="Deactivate"
        pendingLabel="Deactivating…"
        pending={isDeactivating}
        error={deactivateError}
        onConfirm={confirmDeactivate}
        onCancel={closeDeactivate}
      >
        <p>
          <strong>{deactivating?.name}</strong> will no longer be able to sign in, and will be removed from
          any upcoming shifts. Their past shifts are kept.
        </p>
      </ActionDialog>

      <p className="staff__notice" role="status">
        {notice}
      </p>

      <StaffTable refreshKey={refreshKey} onEdit={openEdit} onDeactivate={openDeactivate} />
    </section>
  )
}
