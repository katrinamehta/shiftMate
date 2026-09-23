import type { Shift } from '../api/shifts'
import { formatTime } from '../lib/dates'
import './ShiftCard.css'

export function ShiftCard({ shift }: { shift: Shift }) {
  return (
    <li className={`shift-card shift-card--${shift.status.toLowerCase()}`}>
      <p className="shift-card__time">
        {formatTime(shift.startTime)} – {formatTime(shift.endTime)}
        {shift.endsNextDay && (
          <abbr className="shift-card__next-day" title="Ends the next day">
            +1
          </abbr>
        )}
      </p>
      <p className="shift-card__meta">
        <span className="shift-card__role">{shift.role}</span>
        {shift.assignedStaffName ? (
          <span className="shift-card__assignee">{shift.assignedStaffName}</span>
        ) : (
          <span className="shift-card__unassigned">Unassigned</span>
        )}
      </p>
    </li>
  )
}
