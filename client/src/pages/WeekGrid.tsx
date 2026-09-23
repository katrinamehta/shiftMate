import type { Shift, WeekSchedule } from '../api/shifts'
import { formatDayHeading, weekDays } from '../lib/dates'
import { ShiftCard } from './ShiftCard'
import './WeekGrid.css'

interface WeekGridProps {
  schedule: WeekSchedule
  onSelectShift: (shift: Shift) => void
}

export function WeekGrid({ schedule, onSelectShift }: WeekGridProps) {
  return (
    <ol className="schedule__days">
      {weekDays(schedule.weekStart).map((date) => {
        const shifts = schedule.shifts.filter((shift) => shift.date === date)
        return (
          <li key={date} className="schedule__day" aria-labelledby={`day-${date}`}>
            <h3 id={`day-${date}`} className="schedule__day-heading">
              {formatDayHeading(date)}
            </h3>
            {shifts.length === 0 ? (
              <p className="schedule__empty">No shifts</p>
            ) : (
              <ul className="schedule__shifts">
                {shifts.map((shift) => (
                  <ShiftCard key={shift.id} shift={shift} onSelect={onSelectShift} />
                ))}
              </ul>
            )}
          </li>
        )
      })}
    </ol>
  )
}
