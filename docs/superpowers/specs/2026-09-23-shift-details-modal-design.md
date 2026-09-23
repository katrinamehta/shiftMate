# Shift Details Modal — Design

**Date:** 2026-09-23
**Status:** Approved

## Summary

On the Schedule page, clicking a shift card opens a details modal. Admins see
the shift's details plus Edit, Assign/Unassign, and Delete actions. Employees
(once Phase 6 "My Shifts" exists) see details only. Editing reuses the same
modal/form already used to create a shift. Closing the modal never changes
the displayed week.

## Context

Before this feature, `ShiftsController` only exposes `GET /api/shifts`
(week list) and `POST /api/shifts` (create) — both `Admin`-only. There is no
edit, delete, or assign/unassign endpoint, and no employee-facing schedule
route or endpoint (Phase 6 "Employee Schedule" hasn't started). This design
adds the missing mutation endpoints and the details-modal UI, and makes the
new client component role-aware so it needs no changes when Phase 6 lands.

## Decisions

- **Backend included.** Edit, delete, and assign/unassign endpoints are built
  as part of this work, not stubbed.
- **Employee variant built now.** `ShiftDetailsModal` reads the caller's role
  from `useAuth()` and renders read-only when the user isn't Admin, even
  though only the Admin `/schedule` route exercises it until Phase 6 adds an
  employee route.
- **Assign/unassign are dedicated quick actions**, not routed through Edit.
- **Past shifts are immutable.** Edit, delete, and assign/unassign are all
  blocked (client hides the actions; server enforces it) once a shift's
  start time has passed — mirroring the existing "can't create a shift in
  the past" rule and how deactivating staff preserves past assignments.
- **Assign/unassign get their own endpoints** (`POST .../assign`,
  `POST .../unassign`), matching the existing `POST /api/staff/{id}/deactivate`
  convention, rather than being folded into `PUT`.

## Server API

All new endpoints live on `ShiftsController`, `[Authorize(Roles = "Admin")]`,
strictly `[FromBody]` JSON (no form posts), matching the existing controller.

### `PUT /api/shifts/{id}`

Body: same shape as `POST /api/shifts` (`date`, `startTime`, `endTime`,
`role`, `assignedStaffId`).

Runs the same validation `CreateShiftAsync` already does: date/time format,
role enum, start ≠ end, DST-invalid-time rejection, the new start time not in
the past, role match for the assignee, active-staff-only, and no overlap
with another shift for that assignee — **excluding the shift being edited
from the overlap check**.

Additional checks:
- 404 if `id` doesn't exist.
- 400 `"This shift has already started and can't be changed."` if the
  *current* (pre-edit) shift's start time has already passed.

Success: 200 with the updated `ShiftResponse`. Failure: 400 (validation) or
409 (overlap), same error shapes as `POST`.

### `DELETE /api/shifts/{id}`

Hard delete — shifts don't carry the "preserve history" concern staff
deactivation does.

- 404 if missing.
- 400 with the same past-shift message if the shift already started.
- 204 on success.

### `POST /api/shifts/{id}/assign`

Body: `{ "staffId": number }`.

Same checks as an assignment made during create/edit: staff exists and is
active, role matches the shift's required role, no overlapping shift for
that staff member, shift itself hasn't already started.

- 404 if the shift doesn't exist.
- 400 (validation / past-shift) or 409 (overlap).
- 200 with the updated `ShiftResponse` on success.

### `POST /api/shifts/{id}/unassign`

No body. Clears the assignee.

- 404 if missing.
- 400 with the past-shift message if already started.
- 200 with the updated `ShiftResponse` on success.

## Client

### `client/src/api/shifts.ts`

Add `updateShift(id, input)`, `deleteShift(id)`, `assignShift(id, staffId)`,
`unassignShift(id)`, mirroring the existing `createShift`/`getWeek` style
(`apiRequest` wrapper, same `CreateShiftInput` shape reused for update).

### `ShiftDetailsModal` (new: `client/src/pages/ShiftDetailsModal.tsx`)

Opened when a `ShiftCard` is clicked (`ShiftCard` gains an `onClick` prop;
`WeekGrid` passes it through).

Content, always shown: date, time range (with the existing "+1" next-day
badge), role, assignee name or "Unassigned", status.

Role check: `useAuth()` → `user?.roles.includes('Admin')`. Non-admins see
only the content above — no action buttons, no edit/assign/delete affordance
of any kind.

Admin actions, each hidden (not just disabled) once the shift's start has
already passed — computed client-side from the same date/time already on
the shift, same as the rest of the page:

- **Edit** — closes this modal and opens the existing create/edit `Modal`
  (see below) pre-filled with this shift.
- **Assign** (unassigned shifts only) — expands an inline role-scoped staff
  picker (same "list active staff for this role" call `ShiftForm` already
  makes) with a confirm button → `POST .../assign`. On success the modal's
  own content updates in place (stays open) and the week grid behind it is
  refreshed.
- **Unassign** (assigned shifts only) — a single button, no picker →
  `POST .../unassign`. Same in-place update + background refresh on success.
- **Delete** — opens the existing `ActionDialog` (`variant="delete"`), same
  pattern as staff deactivation in `UsersPage`. On success: details modal
  closes, page shows a notice ("Shift deleted."), grid refreshes.

Errors from assign/unassign/delete surface inside the details modal /
`ActionDialog` respectively (not as a page-level notice), so the user can
retry without losing context.

Closing the details modal (Cancel / Escape / backdrop) never touches
`weekStart` — the schedule stays on whatever week was showing.

### `ShiftForm` edit mode

New optional prop: `shift?: Shift`.

- Present → fields pre-fill from it; the role-scoped staff list loads first
  and the current assignee is then selected once that list resolves; submit
  calls `updateShift(shift.id, values)` instead of `createShift`; submit
  button reads "Save changes" instead of "Create shift".
- Absent → behaves exactly as it does today (create mode).

### `SchedulePage`

The existing single shift-form `Modal` becomes mode-aware: one piece of
state, `editingShift: Shift | null`, alongside the existing `isCreateOpen`
boolean. Title is `"Create shift"` or `"Edit shift"` depending on which is
set. Save success (create or edit) behaves as it does today: close the
modal, show a notice, set `weekStart` to the shift's date, bump the refresh
key.

`ShiftDetailsModal` is rendered alongside the existing modals, opened by a
new `selectedShift: Shift | null` piece of state set from `ShiftCard`'s new
`onClick`.

## Error handling

Follows existing conventions throughout: `userFacingErrorMessage` for
generic failures, `ApiError` 409/400 mapped to inline field errors where the
form already does this (edit reuses `ShiftForm`'s existing handling
verbatim). No new error-handling pattern is introduced.

If the week refreshes in the background while the details modal is open
(e.g. after assign/unassign) and the shift has since changed further
elsewhere, the modal simply keeps showing its last-known state until the
user acts or closes it — no polling or live-sync is added in this pass.

## Testing

- **Server**: integration tests for each new endpoint — success, 404,
  past-shift 400, role-mismatch 400, overlap 409 — extending the existing
  `ShiftsController` test coverage.
- **Client**: component tests for `ShiftDetailsModal` (action visibility by
  role and by past/future shift, assign/unassign/delete happy and error
  paths) and for `ShiftForm`'s edit mode (prefill, `PUT` call, label swap).
- **e2e**: out of scope for this pass — flagged for the `e2e-test-writer`
  agent as a follow-up once this phase lands, per existing project
  convention.

## Out of scope

- The employee-facing `/my-shifts` route and its scoped `GET` endpoint
  (Phase 6 — `ShiftDetailsModal` is built ready for it, but nothing here
  wires up that route).
- Any change to `GET /api/shifts` authorization.
- Live/real-time sync of an open details modal with server-side changes.
