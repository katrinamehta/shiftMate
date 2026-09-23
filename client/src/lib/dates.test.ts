import { describe, expect, it } from 'vitest'
import { addDays, formatDayHeading, formatShortDate, formatTime, weekDays } from './dates'

describe('addDays', () => {
  it.each([
    ['2026-09-21', 7, '2026-09-28'],
    ['2026-09-21', -7, '2026-09-14'],
    ['2026-12-28', 7, '2027-01-04'],
    ['2026-03-02', -1, '2026-03-01'],
    // Across a North American DST change.
    ['2026-03-07', 1, '2026-03-08'],
    ['2026-11-01', 1, '2026-11-02'],
  ])('%s + %i days is %s', (date, days, expected) => expect(addDays(date, days)).toBe(expected))
})

describe('weekDays', () => {
  it('lists the seven dates from the week start', () => {
    expect(weekDays('2026-09-28')).toEqual([
      '2026-09-28',
      '2026-09-29',
      '2026-09-30',
      '2026-10-01',
      '2026-10-02',
      '2026-10-03',
      '2026-10-04',
    ])
  })
})

describe('formatDayHeading', () => {
  it('shows the weekday, month and day', () => {
    expect(formatDayHeading('2026-09-21')).toBe('Mon, Sep 21')
  })
})

describe('formatShortDate', () => {
  it('shows the month and day', () => {
    expect(formatShortDate('2026-10-04')).toBe('Oct 4')
  })
})

describe('formatTime', () => {
  it.each([
    ['00:00', '12:00 AM'],
    ['09:05', '9:05 AM'],
    ['12:30', '12:30 PM'],
    ['18:00', '6:00 PM'],
    ['23:59', '11:59 PM'],
  ])('formats %s as %s', (time, expected) => expect(formatTime(time)).toBe(expected))
})
