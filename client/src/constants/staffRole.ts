export const STAFF_ROLES = ['Server', 'Cook', 'Manager'] as const
export type StaffRole = (typeof STAFF_ROLES)[number]
