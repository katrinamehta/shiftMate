import { useEffect, useState } from 'react'
import { userFacingErrorMessage } from '../api/client'
import { getWeek, type Shift, type WeekSchedule } from '../api/shifts'
import { Modal } from '../components/Modal'
import { WeekNav } from '../components/WeekNav'
import { formatDayHeading } from '../lib/dates'
import { ShiftForm } from './ShiftForm'
import { WeekGrid } from './WeekGrid'
import './SchedulePage.css'

const LOAD_FAILED_MESSAGE = "Couldn't load the schedule. Please try again."

export function SchedulePage() {
  // Undefined means "this week", resolved by the server in the restaurant's
  // timezone rather than guessed from the browser's clock.
  const [weekStart, setWeekStart] = useState<string | undefined>(undefined)
  const [schedule, setSchedule] = useState<WeekSchedule | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [isCreating, setIsCreating] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  // Bumped after a create, or by "Try again", to refetch the same week.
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
        <WeekGrid schedule={schedule} />
      )}
    </section>
  )
}
