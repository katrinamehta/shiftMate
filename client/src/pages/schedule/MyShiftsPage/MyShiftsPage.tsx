import { useEffect, useState } from 'react'
import { userFacingErrorMessage } from '../../../api/client'
import { getMyWeek, type Shift, type WeekSchedule } from '../../../api/shifts'
import { PageHeader } from '../../../components/PageHeader'
import { WeekNav } from '../../../components/WeekNav'
import { ShiftDetailsDialog } from '../ShiftDetailsDialog/ShiftDetailsDialog'
import { WeekGrid } from '../../../components/WeekGrid'
import './MyShiftsPage.css'

const LOAD_FAILED_MESSAGE = "Couldn't load your shifts. Please try again."

// Read-only counterpart to SchedulePage for Employees: same week-navigation
// and shift-details viewing, but no create/edit/assign/delete actions —
// ShiftDetailsModal already hides those for a non-Admin viewer.
export function MyShiftsPage() {
  // Undefined means "this week", resolved by the server in the restaurant's
  // timezone rather than guessed from the browser's clock.
  const [weekStart, setWeekStart] = useState<string | undefined>(undefined)
  const [schedule, setSchedule] = useState<WeekSchedule | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [selectedShift, setSelectedShift] = useState<Shift | null>(null)
  // Bumped by "Try again" to refetch the same week.
  const [refreshKey, setRefreshKey] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    getMyWeek(weekStart, controller.signal)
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
    setWeekStart(date)
  }

  const retry = () => {
    setError(null)
    setSchedule(null)
    setRefreshKey((key) => key + 1)
  }

  const openDetails = (shift: Shift) => {
    setSelectedShift(shift)
  }

  const shownWeek = schedule?.weekStart

  return (
    <section className="my-shifts">
      <PageHeader eyebrow="Front of house" title="My Shifts" />

      {/* ShiftDetailsModal hides every admin action (Edit/Assign/Unassign/Delete)
          for a non-Admin viewer, so onEdit/onDeleteRequested/onChanged below are
          unreachable here — they're only required by ShiftDetailsDialog's props. */}
      <ShiftDetailsDialog
        shift={selectedShift}
        onClose={() => setSelectedShift(null)}
        onEdit={() => {}}
        onDeleteRequested={() => {}}
        onChanged={setSelectedShift}
      />

      <WeekNav shownWeek={shownWeek} onNavigate={goToWeek} />

      {error ? (
        <div className="schedule__error" role="alert">
          <p className="schedule__message schedule__message--error">{error}</p>
          <button type="button" className="schedule__nav-button" onClick={retry}>
            Try again
          </button>
        </div>
      ) : schedule === null ? (
        <p className="schedule__message">Loading your shifts…</p>
      ) : (
        <WeekGrid schedule={schedule} onSelectShift={openDetails} />
      )}
    </section>
  )
}
