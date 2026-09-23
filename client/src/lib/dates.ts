// Helpers for timezone-free calendar dates (yyyy-MM-dd) and wall-clock times
// (HH:mm). Arithmetic runs in UTC so the browser's own timezone and DST
// changes can never shift a date by a day.

function parse(date: string): Date {
  const [year, month, day] = date.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day))
}

function toIsoDate(value: Date): string {
  return value.toISOString().slice(0, 10)
}

export function addDays(date: string, days: number): string {
  const value = parse(date)
  value.setUTCDate(value.getUTCDate() + days)
  return toIsoDate(value)
}

// The 7 dates of the week starting on weekStart.
export function weekDays(weekStart: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))
}

// "Mon, Sep 21"
export function formatDayHeading(date: string): string {
  return parse(date).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  })
}

// "Sep 21"
export function formatShortDate(date: string): string {
  return parse(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
}

// "18:00" -> "6:00 PM"
export function formatTime(time: string): string {
  const [hours, minutes] = time.split(':').map(Number)
  const period = hours < 12 ? 'AM' : 'PM'
  const hour12 = hours % 12 === 0 ? 12 : hours % 12
  return `${hour12}:${String(minutes).padStart(2, '0')} ${period}`
}

// Today's date in the browser's timezone, e.g. as a date input's minimum.
export function todayLocal(): string {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

// Best-effort "has this already started" check using the browser's own clock —
// the client doesn't know the restaurant's timezone offset, so (like
// todayLocal()) this treats the shift's date/time as browser-local. It only
// decides which action buttons to show; the server is still the source of truth.
export function isPast(date: string, time: string): boolean {
  const [year, month, day] = date.split('-').map(Number)
  const [hours, minutes] = time.split(':').map(Number)
  return new Date(year, month - 1, day, hours, minutes).getTime() <= Date.now()
}
