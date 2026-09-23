import { apiRequest } from './client'
import type { StaffRole } from '../constants/staffRole'
import type { ShiftStatus } from '../constants/shiftStatus'

// Dates (yyyy-MM-dd) and times (HH:mm) are all in the restaurant's timezone,
// never the browser's — the server does every conversion.
export interface Shift {
  id: number
  date: string
  startTime: string
  endTime: string
  endsNextDay: boolean
  role: StaffRole
  assignedStaffId: number | null
  assignedStaffName: string | null
  status: ShiftStatus
}

export interface WeekSchedule {
  // The week's Monday.
  weekStart: string
  shifts: Shift[]
}

// Pass any date in the wanted week, or omit it for the current week.
export function getWeek(weekStart?: string, signal?: AbortSignal): Promise<WeekSchedule> {
  return apiRequest<WeekSchedule>('/api/shifts', { params: { weekStart }, signal })
}

export interface CreateShiftInput {
  date: string
  // An end earlier than the start ends the next day.
  startTime: string
  endTime: string
  role: StaffRole
  // Omit (or null) to leave the shift unassigned.
  assignedStaffId?: number | null
}

export function createShift(input: CreateShiftInput): Promise<Shift> {
  return apiRequest<Shift>('/api/shifts', { method: 'POST', data: input })
}
