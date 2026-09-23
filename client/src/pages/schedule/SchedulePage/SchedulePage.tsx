import { useEffect, useState } from 'react'
import { userFacingErrorMessage } from '../../../api/client'
import { getWeek, type Shift, type WeekSchedule } from '../../../api/shifts'
import { PageHeader } from '../../../components/PageHeader'
import { WeekNav } from '../../../components/WeekNav'
import { formatDayHeading } from '../../../lib/dates'
import { DeleteShiftDialog } from '../DeleteShiftDialog/DeleteShiftDialog'
import { ShiftDetailsDialog } from '../ShiftDetailsDialog/ShiftDetailsDialog'
import { ShiftFormModal } from '../ShiftFormModal/ShiftFormModal'
import { WeekGrid } from '../../../components/WeekGrid'
import './SchedulePage.css'

const LOAD_FAILED_MESSAGE = "Couldn't load the schedule. Please try again."

export function SchedulePage() {
  // Undefined means "this week", resolved by the server in the restaurant's
  // timezone rather than guessed from the browser's clock.
  const [weekStart, setWeekStart] = useState<string | undefined>(undefined)
  const [schedule, setSchedule] = useState<WeekSchedule | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [editingShift, setEditingShift] = useState<Shift | null>(null)
  const [selectedShift, setSelectedShift] = useState<Shift | null>(null)
  const [deletingShift, setDeletingShift] = useState<Shift | null>(null)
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

  // The details dialog stays open underneath the delete confirmation, so
  // selectedShift is deliberately left alone here.
  const openDelete = (shift: Shift) => {
    setDeletingShift(shift)
  }

  const handleDeleted = () => {
    setDeletingShift(null)
    setSelectedShift(null)
    setNotice('Shift deleted.')
    setRefreshKey((key) => key + 1)
  }

  const shownWeek = schedule?.weekStart

  return (
    <section className="schedule">
      <PageHeader
        eyebrow="On the line"
        title="Schedule"
        actionLabel="Create shift"
        onAction={() => {
          setNotice(null)
          setIsCreateOpen(true)
        }}
      />

      <ShiftFormModal open={isCreateOpen} onClose={() => setIsCreateOpen(false)} onSuccess={handleCreated} />

      <ShiftFormModal
        shift={editingShift}
        open={editingShift !== null}
        onClose={() => setEditingShift(null)}
        onSuccess={handleUpdated}
      />

      <ShiftDetailsDialog
        shift={selectedShift}
        onClose={() => setSelectedShift(null)}
        onEdit={openEdit}
        onDeleteRequested={openDelete}
        onChanged={handleShiftChanged}
      />

      <DeleteShiftDialog shift={deletingShift} onCancel={() => setDeletingShift(null)} onDeleted={handleDeleted} />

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
