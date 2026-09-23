import { apiRequest } from './client'

export const STAFF_ROLES = ['Server', 'Cook', 'Manager'] as const
export type StaffRole = (typeof STAFF_ROLES)[number]

export interface StaffMember {
  id: number
  name: string
  email: string
  role: StaffRole
  phoneNumber: string
  isActive: boolean
  // The Admin auth-role account, which can't be deactivated.
  isAdmin: boolean
}

export interface StaffListFilters {
  search?: string
  role?: StaffRole | ''
}

export function listStaff(filters: StaffListFilters, signal?: AbortSignal): Promise<StaffMember[]> {
  const search = filters.search?.trim()
  return apiRequest<StaffMember[]>('/api/staff', {
    params: { search: search || undefined, role: filters.role || undefined },
    signal,
  })
}

export interface CreateStaffInput {
  name: string
  email: string
  phoneNumber: string
  role: StaffRole
  password: string
}

export function createStaff(input: CreateStaffInput): Promise<StaffMember> {
  return apiRequest<StaffMember>('/api/staff', { method: 'POST', data: input })
}

// Omit password to keep the staff member's current one.
export type UpdateStaffInput = Omit<CreateStaffInput, 'password'> & { password?: string }

export function updateStaff(id: number, input: UpdateStaffInput): Promise<StaffMember> {
  return apiRequest<StaffMember>(`/api/staff/${id}`, { method: 'PUT', data: input })
}

// Soft delete: the member is hidden from the roster and can no longer sign in.
export function deactivateStaff(id: number): Promise<StaffMember> {
  return apiRequest<StaffMember>(`/api/staff/${id}/deactivate`, { method: 'POST' })
}
