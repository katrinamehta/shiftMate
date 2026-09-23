import { addDays, formatShortDate } from '../lib/dates'
import './WeekNav.css'

interface WeekNavProps {
  // The Monday of the week currently shown, or undefined while it's still loading.
  shownWeek: string | undefined
  // undefined means "this week", resolved by the server rather than guessed
  // from the browser's clock.
  onNavigate: (date: string | undefined) => void
}

export function WeekNav({ shownWeek, onNavigate }: WeekNavProps) {
  const shift = (days: number) => shownWeek && onNavigate(addDays(shownWeek, days))

  return (
    <nav className="schedule__nav" aria-label="Week">
      <button
        type="button"
        className="schedule__nav-button"
        disabled={!shownWeek}
        onClick={() => shift(-7)}
      >
        ‹ Prev week
      </button>
      <h2 className="schedule__week">{shownWeek && `Week of ${formatShortDate(shownWeek)}`}</h2>
      <button type="button" className="schedule__nav-button" onClick={() => onNavigate(undefined)}>
        This week
      </button>
      <button
        type="button"
        className="schedule__nav-button"
        disabled={!shownWeek}
        onClick={() => shift(7)}
      >
        Next week ›
      </button>
    </nav>
  )
}
