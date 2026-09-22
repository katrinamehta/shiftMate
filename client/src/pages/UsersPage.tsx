import { useState } from 'react'
import { STAFF_ROLES, type StaffMember, type StaffRole } from '../api/staff'
import { Modal } from '../components/Modal'
import { StaffForm } from './StaffForm'
import { StaffTable } from './StaffTable'
import './UsersPage.css'

export function UsersPage() {
  const [search, setSearch] = useState('')
  const [role, setRole] = useState<StaffRole | ''>('')
  const [isAddOpen, setIsAddOpen] = useState(false)
  const [isCreating, setIsCreating] = useState(false)
  const [editing, setEditing] = useState<StaffMember | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  // Bumped after a create or edit so the table refetches with the current filters.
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

      <p className="staff__notice" role="status">
        {notice}
      </p>

      <div className="staff__filters" role="search">
        <label className="staff__field staff__field--search">
          Search by name
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="e.g. Jordan"
            autoComplete="off"
          />
        </label>
        <label className="staff__field">
          Role
          <select value={role} onChange={(e) => setRole(e.target.value as StaffRole | '')}>
            <option value="">All roles</option>
            {STAFF_ROLES.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </label>
      </div>

      <StaffTable search={search} role={role} refreshKey={refreshKey} onEdit={openEdit} />
    </section>
  )
}
