// Mirrors server/Models/Auth/Role.cs. Controls what the user can access.
//
// A plain `const` object + derived union, not a TS `enum` — this project's
// tsconfig sets `erasableSyntaxOnly`, which rejects `enum` because it emits
// non-erasable runtime code. This gives the same `AccessRole.Admin` usage.
export const AccessRole = {
  Admin: 'Admin',
  Employee: 'Employee',
} as const
export type AccessRole = (typeof AccessRole)[keyof typeof AccessRole]

// Mirrors server/Models/Enums/StaffRole.cs. The staff member's job title —
// never grants Admin access.
export const JobRole = {
  Server: 'Server',
  Cook: 'Cook',
  Manager: 'Manager',
} as const
export type JobRole = (typeof JobRole)[keyof typeof JobRole]
