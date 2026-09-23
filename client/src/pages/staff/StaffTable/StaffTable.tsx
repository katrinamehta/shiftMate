import { useEffect, useState } from 'react'
import { userFacingErrorMessage } from '../../../api/client'
import { listStaff, type StaffMember } from '../../../api/staff'
import { DeactivateIcon } from '../../../components/DeactivateIcon'
import { PencilIcon } from '../../../components/PencilIcon'
import { formatPhoneNumber } from '../../../lib/phone'
import './StaffTable.css'

const LOAD_FAILED_MESSAGE = "Couldn't load staff. Please try again."

interface StaffTableProps {
  // Bump to refetch, e.g. after a staff member is added.
  refreshKey: number
  onEdit: (member: StaffMember) => void
  onDeactivate: (member: StaffMember) => void
}

export function StaffTable({ refreshKey, onEdit, onDeactivate }: StaffTableProps) {
  const [staff, setStaff] = useState<StaffMember[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  // Bumped by "Try again" to re-run the fetch effect.
  const [retryKey, setRetryKey] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    listStaff({ signal: controller.signal })
      .then((result) => {
        setStaff(result)
        setError(null)
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return
        setError(userFacingErrorMessage(err, LOAD_FAILED_MESSAGE))
      })

    return () => controller.abort()
  }, [refreshKey, retryKey])

  const retry = () => {
    setError(null)
    setStaff(null)
    setRetryKey((key) => key + 1)
  }

  if (error) {
    return (
      <div className="staff-table__error" role="alert">
        <p className="staff-table__message staff-table__message--error">{error}</p>
        <button type="button" className="staff-table__retry" onClick={retry}>
          Try again
        </button>
      </div>
    )
  }

  if (staff === null) {
    return <p className="staff-table__message">Loading staff…</p>
  }

  if (staff.length === 0) {
    return <p className="staff-table__message">No staff members yet.</p>
  }

  return (
      <table className="staff-table">
        <thead>
          <tr>
            <th scope="col">Name</th>
            <th scope="col">Role</th>
            <th scope="col">Phone</th>
            <th scope="col">Email</th>
            <th scope="col">
              <span className="staff-table__visually-hidden">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {staff.map((member) => (
            <tr key={member.id}>
              <td data-label="Name" className="staff-table__name">
                {member.name}
              </td>
              <td data-label="Role">
                <span className="staff-table__role">{member.role}</span>
              </td>
              <td data-label="Phone" className="staff-table__mono">
                {formatPhoneNumber(member.phoneNumber)}
              </td>
              <td data-label="Email" className="staff-table__email">
                {member.email}
              </td>
              <td data-label="Actions" className="staff-table__actions">
                <button
                  type="button"
                  className="staff-table__icon-button"
                  aria-label={`Edit ${member.name}`}
                  title="Edit"
                  onClick={() => onEdit(member)}
                >
                  <PencilIcon />
                </button>
                {/* Cosmetic guard only — the server refuses to deactivate the admin. */}
                {!member.isAdmin && (
                  <button
                    type="button"
                    className="staff-table__icon-button staff-table__icon-button--danger"
                    aria-label={`Deactivate ${member.name}`}
                    title="Deactivate"
                    onClick={() => onDeactivate(member)}
                  >
                    <DeactivateIcon />
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
  )
}
