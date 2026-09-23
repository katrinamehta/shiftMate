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

// Same shape as getWeek, but scoped to the authenticated employee's own shifts.
export function getMyWeek(weekStart?: string, signal?: AbortSignal): Promise<WeekSchedule> {
  return apiRequest<WeekSchedule>('/api/shifts/mine', { params: { weekStart }, signal })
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

export function updateShift(id: number, input: CreateShiftInput): Promise<Shift> {
  return apiRequest<Shift>(`/api/shifts/${id}`, { method: 'PUT', data: input })
}

// 204 No Content, so apiRequest resolves to undefined.
export function deleteShift(id: number): Promise<void> {
  return apiRequest<void>(`/api/shifts/${id}`, { method: 'DELETE' })
}

export function assignShift(id: number, staffId: number): Promise<Shift> {
  return apiRequest<Shift>(`/api/shifts/${id}/assign`, { method: 'POST', data: { staffId } })
}

export function unassignShift(id: number): Promise<Shift> {
  return apiRequest<Shift>(`/api/shifts/${id}/unassign`, { method: 'POST' })
}
