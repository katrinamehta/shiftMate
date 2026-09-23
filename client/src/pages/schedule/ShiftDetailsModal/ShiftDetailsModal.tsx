import { useEffect, useState } from 'react'
import { userFacingErrorMessage } from '../../../api/client'
import { assignShift, unassignShift, type Shift } from '../../../api/shifts'
import { listStaff, type StaffMember } from '../../../api/staff'
import { useAuth } from '../../../auth/useAuth'
import { formatDayHeading, formatTime, isPast } from '../../../lib/dates'
import './ShiftDetailsModal.css'

const ASSIGN_FAILED_MESSAGE = "Couldn't assign this shift. Please try again."
const UNASSIGN_FAILED_MESSAGE = "Couldn't unassign this shift. Please try again."
const STAFF_LOAD_FAILED_MESSAGE = "Couldn't load staff for this role."

interface ShiftDetailsModalProps {
  shift: Shift
  onEdit: (shift: Shift) => void
  onDeleteRequested: (shift: Shift) => void
  // Called after a successful assign/unassign with the updated shift.
  onChanged: (shift: Shift) => void
}

// Rendered as the children of the "Shift details" Modal in ShiftDetailsDialog,
// the same way ShiftForm is rendered as the create/edit Modal's children in
// ShiftFormModal — so it starts fresh each time that Modal opens for a
// (possibly different) shift.
export function ShiftDetailsModal({ shift, onEdit, onDeleteRequested, onChanged }: ShiftDetailsModalProps) {
  const { user } = useAuth()
  const canManage = (user?.roles.includes('Admin') ?? false) && !isPast(shift.date, shift.startTime)

  const [isPicking, setIsPicking] = useState(false)
  const [pickedStaffId, setPickedStaffId] = useState('')
  const [lookup, setLookup] = useState<{ staff: StaffMember[]; error: string | null } | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [assignmentError, setAssignmentError] = useState<string | null>(null)

  useEffect(() => {
    if (!isPicking) return
    const controller = new AbortController()
    listStaff({ role: shift.role, signal: controller.signal })
      .then((staff) => setLookup({ staff, error: null }))
      .catch((err: unknown) => {
        if (controller.signal.aborted) return
        setLookup({ staff: [], error: userFacingErrorMessage(err, STAFF_LOAD_FAILED_MESSAGE) })
      })
    return () => controller.abort()
  }, [isPicking, shift.role])

  const openPicker = () => {
    setAssignmentError(null)
    setPickedStaffId('')
    setLookup(null)
    setIsPicking(true)
  }

  const cancelPicker = () => {
    setIsPicking(false)
    setPickedStaffId('')
    setAssignmentError(null)
  }

  const confirmAssign = async () => {
    if (!pickedStaffId) return
    setAssignmentError(null)
    setIsSaving(true)
    try {
      const updated = await assignShift(shift.id, Number(pickedStaffId))
      setIsPicking(false)
      setPickedStaffId('')
      onChanged(updated)
    } catch (err) {
      setAssignmentError(userFacingErrorMessage(err, ASSIGN_FAILED_MESSAGE))
    } finally {
      setIsSaving(false)
    }
  }

  const confirmUnassign = async () => {
    setAssignmentError(null)
    setIsSaving(true)
    try {
      onChanged(await unassignShift(shift.id))
    } catch (err) {
      setAssignmentError(userFacingErrorMessage(err, UNASSIGN_FAILED_MESSAGE))
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div className="shift-details">
      <dl className="shift-details__list">
        <div className="shift-details__row">
          <dt>Date</dt>
          <dd>{formatDayHeading(shift.date)}</dd>
        </div>
        <div className="shift-details__row">
          <dt>Time</dt>
          <dd>
            {formatTime(shift.startTime)} – {formatTime(shift.endTime)}
            {shift.endsNextDay && <span className="shift-details__next-day"> (ends next day)</span>}
          </dd>
        </div>
        <div className="shift-details__row">
          <dt>Role</dt>
          <dd>{shift.role}</dd>
        </div>
        <div className="shift-details__row">
          <dt>Assigned to</dt>
          <dd>{shift.assignedStaffName ?? 'Unassigned'}</dd>
        </div>
      </dl>

      {canManage && (
        <div className="shift-details__actions">
          <button type="button" className="shift-details__action" onClick={() => onEdit(shift)}>
            Edit
          </button>

          {shift.assignedStaffId === null ? (
            !isPicking && (
              <button type="button" className="shift-details__action" onClick={openPicker}>
                Assign
              </button>
            )
          ) : (
            <button type="button" className="shift-details__action" onClick={confirmUnassign} disabled={isSaving}>
              {isSaving ? 'Unassigning…' : 'Unassign'}
            </button>
          )}

          <button
            type="button"
            className="shift-details__action shift-details__action--danger"
            onClick={() => onDeleteRequested(shift)}
          >
            Delete
          </button>
        </div>
      )}

      {canManage && isPicking && (
        <div className="shift-details__picker">
          <label htmlFor="shift-details-assignee">Assign to</label>
          <select
            id="shift-details-assignee"
            value={pickedStaffId}
            onChange={(e) => setPickedStaffId(e.target.value)}
            disabled={lookup === null}
          >
            <option value="">{lookup === null ? 'Loading staff…' : 'Choose someone'}</option>
            {lookup?.staff.map((member) => (
              <option key={member.id} value={String(member.id)}>
                {member.name}
              </option>
            ))}
          </select>
          {lookup?.error && (
            <p className="shift-details__error" role="alert">
              {lookup.error}
            </p>
          )}
          {assignmentError && (
            <p className="shift-details__error" role="alert">
              {assignmentError}
            </p>
          )}
          {lookup && lookup.staff.length === 0 && !lookup.error && (
            <p className="shift-details__hint">No active {shift.role.toLowerCase()}s yet.</p>
          )}
          <div className="shift-details__picker-actions">
            <button type="button" onClick={cancelPicker} disabled={isSaving}>
              Cancel
            </button>
            <button type="button" onClick={confirmAssign} disabled={!pickedStaffId || isSaving}>
              {isSaving ? 'Assigning…' : 'Assign'}
            </button>
          </div>
        </div>
      )}

      {assignmentError && !isPicking && (
        <p className="shift-details__error" role="alert">
          {assignmentError}
        </p>
      )}
    </div>
  )
}
