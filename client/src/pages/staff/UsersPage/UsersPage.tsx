import { useState } from 'react'
import type { StaffMember } from '../../../api/staff'
import { PageHeader } from '../../../components/PageHeader'
import { DeactivateStaffDialog } from '../DeactivateStaffDialog/DeactivateStaffDialog'
import { StaffFormModal } from '../StaffFormModal/StaffFormModal'
import { StaffTable } from '../StaffTable/StaffTable'
import './UsersPage.css'

export function UsersPage() {
  const [isAddOpen, setIsAddOpen] = useState(false)
  const [editing, setEditing] = useState<StaffMember | null>(null)
  const [deactivating, setDeactivating] = useState<StaffMember | null>(null)
  // Bumped after a create, edit or deactivation so the table refetches.
  const [refreshKey, setRefreshKey] = useState(0)

  const handleCreated = () => {
    setIsAddOpen(false)
    setRefreshKey((key) => key + 1)
  }

  const handleUpdated = () => {
    setEditing(null)
    setRefreshKey((key) => key + 1)
  }

  const openEdit = (member: StaffMember) => {
    setEditing(member)
  }

  const openDeactivate = (member: StaffMember) => {
    setDeactivating(member)
  }

  const handleDeactivated = () => {
    setDeactivating(null)
    setRefreshKey((key) => key + 1)
  }

  return (
    <section className="staff">
      <PageHeader
        eyebrow="Back of house"
        title="Staff"
        actionLabel="Add staff"
        onAction={() => setIsAddOpen(true)}
      />

      <StaffFormModal open={isAddOpen} onClose={() => setIsAddOpen(false)} onSuccess={handleCreated} />

      <StaffFormModal
        staff={editing}
        open={editing !== null}
        onClose={() => setEditing(null)}
        onSuccess={handleUpdated}
      />

      <DeactivateStaffDialog
        member={deactivating}
        onCancel={() => setDeactivating(null)}
        onDeactivated={handleDeactivated}
      />

      <StaffTable refreshKey={refreshKey} onEdit={openEdit} onDeactivate={openDeactivate} />
    </section>
  )
}
