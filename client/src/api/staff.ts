import { apiFetch } from './client'

export const STAFF_ROLES = ['Server', 'Cook', 'Manager'] as const
export type StaffRole = (typeof STAFF_ROLES)[number]

export interface StaffMember {
  id: number
  name: string
  email: string
  role: StaffRole
  phoneNumber: string
  isActive: boolean
}

export interface StaffListFilters {
  search?: string
  role?: StaffRole | ''
}

export function listStaff(filters: StaffListFilters, signal?: AbortSignal): Promise<StaffMember[]> {
  const params = new URLSearchParams()
  const search = filters.search?.trim()
  if (search) params.set('search', search)
  if (filters.role) params.set('role', filters.role)
  const query = params.toString()
  return apiFetch<StaffMember[]>(`/api/staff${query ? `?${query}` : ''}`, { signal })
}
