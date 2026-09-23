import { useEffect, useState } from 'react'
import { userFacingErrorMessage } from '../api/client'
import { deleteShift, getWeek, type Shift, type WeekSchedule } from '../api/shifts'
import { ActionDialog } from '../components/ActionDialog'
import { Modal } from '../components/Modal'
import { WeekNav } from '../components/WeekNav'
import { formatDayHeading, formatTime } from '../lib/dates'
import { ShiftDetailsModal } from './ShiftDetailsModal'
import { ShiftForm } from './ShiftForm'
import { WeekGrid } from './WeekGrid'
import './SchedulePage.css'

const LOAD_FAILED_MESSAGE = "Couldn't load the schedule. Please try again."
const DELETE_FAILED_MESSAGE = "Couldn't delete this shift. Please try again."

export function SchedulePage() {
  // Undefined means "this week", resolved by the server in the restaurant's
  // timezone rather than guessed from the browser's clock.
  const [weekStart, setWeekStart] = useState<string | undefined>(undefined)
  const [schedule, setSchedule] = useState<WeekSchedule | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [isCreating, setIsCreating] = useState(false)
  const [editingShift, setEditingShift] = useState<Shift | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [selectedShift, setSelectedShift] = useState<Shift | null>(null)
  const [deletingShift, setDeletingShift] = useState<Shift | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  // Bumped after a create, edit, delete, assign/unassign, or "Try again", to
  // refetch the same week.
  const [refreshKey, setRefreshKey] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    getWeek(weekStart, controller.signal)
      .then((result) => {
        setSchedule(result)
        setError(null)
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return
        setError(userFacingErrorMessage(err, LOAD_FAILED_MESSAGE))
      })
    return () => controller.abort()
  }, [weekStart, refreshKey])

  const goToWeek = (date: string | undefined) => {
    setNotice(null)
    setWeekStart(date)
  }

  const retry = () => {
    setError(null)
    setSchedule(null)
    setRefreshKey((key) => key + 1)
  }

  const handleCreated = (shift: Shift) => {
    setIsCreateOpen(false)
    setNotice(`Shift created for ${formatDayHeading(shift.date)}.`)
    // Show the week the new shift landed in; the server snaps any date to its Monday.
    setWeekStart(shift.date)
    setRefreshKey((key) => key + 1)
  }

  const openEdit = (shift: Shift) => {
    setNotice(null)
    setSelectedShift(null)
    setEditingShift(shift)
  }

  const handleUpdated = (shift: Shift) => {
    setEditingShift(null)
    setNotice(`Shift updated for ${formatDayHeading(shift.date)}.`)
    setWeekStart(shift.date)
    setRefreshKey((key) => key + 1)
  }

  const openDetails = (shift: Shift) => {
    setNotice(null)
    setSelectedShift(shift)
  }

  // After a successful assign/unassign: the details modal stays open showing
  // the updated shift, and the grid behind it refreshes.
  const handleShiftChanged = (shift: Shift) => {
    setSelectedShift(shift)
    setRefreshKey((key) => key + 1)
  }

  const openDelete = (shift: Shift) => {
    setDeleteError(null)
    setDeletingShift(shift)
  }

  const closeDelete = () => {
    setDeletingShift(null)
    setDeleteError(null)
  }

  const confirmDelete = async () => {
    if (!deletingShift) return
    setDeleteError(null)
    setIsDeleting(true)
    try {
      await deleteShift(deletingShift.id)
      setDeletingShift(null)
      setSelectedShift(null)
      setNotice('Shift deleted.')
      setRefreshKey((key) => key + 1)
    } catch (err) {
      setDeleteError(userFacingErrorMessage(err, DELETE_FAILED_MESSAGE))
    } finally {
      setIsDeleting(false)
    }
  }

  const shownWeek = schedule?.weekStart

  return (
    <section className="schedule">
      <header className="schedule__header">
        <div className="schedule__heading">
          <p className="schedule__eyebrow">On the line</p>
          <h1 className="schedule__title">Schedule</h1>
        </div>
        <button
          type="button"
          className="schedule__create"
          onClick={() => {
            setNotice(null)
            setIsCreateOpen(true)
          }}
        >
          Create shift
        </button>
      </header>

      <Modal
        open={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        title="Create shift"
        eyebrow="Schedule"
        dismissible={!isCreating}
      >
        <ShiftForm
          onSuccess={handleCreated}
          onCancel={() => setIsCreateOpen(false)}
          onPendingChange={setIsCreating}
        />
      </Modal>

      <Modal
        open={editingShift !== null}
        onClose={() => setEditingShift(null)}
        title="Edit shift"
        eyebrow="Schedule"
        dismissible={!isSaving}
      >
        {editingShift && (
          <ShiftForm
            shift={editingShift}
            onSuccess={handleUpdated}
            onCancel={() => setEditingShift(null)}
            onPendingChange={setIsSaving}
          />
        )}
      </Modal>

      <Modal
        open={selectedShift !== null}
        onClose={() => setSelectedShift(null)}
        title="Shift details"
        eyebrow="Schedule"
      >
        {selectedShift && (
          <ShiftDetailsModal
            shift={selectedShift}
            onEdit={openEdit}
            onDeleteRequested={openDelete}
            onChanged={handleShiftChanged}
          />
        )}
      </Modal>

      <ActionDialog
        open={deletingShift !== null}
        title="Delete shift"
        eyebrow="Schedule"
        variant="delete"
        confirmLabel="Delete"
        pendingLabel="Deleting…"
        pending={isDeleting}
        error={deleteError}
        onConfirm={confirmDelete}
        onCancel={closeDelete}
      >
        {deletingShift && (
          <p>
            The shift on <strong>{formatDayHeading(deletingShift.date)}</strong> from{' '}
            <strong>
              {formatTime(deletingShift.startTime)} – {formatTime(deletingShift.endTime)}
            </strong>{' '}
            will be permanently removed.
          </p>
        )}
      </ActionDialog>

      <p className="schedule__notice" role="status">
        {notice}
      </p>

      <WeekNav shownWeek={shownWeek} onNavigate={goToWeek} />

      {error ? (
        <div className="schedule__error" role="alert">
          <p className="schedule__message schedule__message--error">{error}</p>
          <button type="button" className="schedule__nav-button" onClick={retry}>
            Try again
          </button>
        </div>
      ) : schedule === null ? (
        <p className="schedule__message">Loading schedule…</p>
      ) : (
        <WeekGrid schedule={schedule} onSelectShift={openDetails} />
      )}
    </section>
  )
}
