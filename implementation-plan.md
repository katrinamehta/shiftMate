# Implementation Plan

A staff scheduling system for a single restaurant location, built with a React + TypeScript + Vite client (`/client`) and an ASP.NET Core Web API server (`/server`), using PostgreSQL via EF Core, ASP.NET Core Identity with database sessions, and Docker Compose.

## Phase 1: Project Setup

- [x] Scaffold `/server` (ASP.NET Core Web API, .NET 10 LTS) and `/client` (React + TypeScript + Vite)
- [x] Add EF Core with Npgsql and connect the server to PostgreSQL
- [x] Configure CORS so the client can call the API with credentials
- [x] Write development Dockerfiles for `/server` and `/client`
- [x] Configure Docker Compose with `server`, `client`, and `db` services
- [x] Add a health check endpoint and verify the full application starts with `docker compose up --build`
- [x] Ensure the frontend can also start independently with `npm install` and `npm run dev`


## Phase 2: Database Models and Migrations

- [x] Model `Staff` (name, staff role, phone number, active status), linked one-to-one with an Identity user account, which remains the source of truth for email and login credentials
- [x] Model `Shift` as one staffing slot (start time, end time, required role, zero or one assigned staff member) — status is derived as Assigned/Unassigned from whether a staff member is assigned, not stored; multiple staffing needs for the same role and time are separate shift records
- [x] Add a single configured restaurant timezone setting, used for schedule dates and past-shift checks
- [x] Create and apply the initial EF Core migration
- [x] Seed a single Admin account on startup

## Phase 3: Authentication and Role-Based Access

- [x] Configure ASP.NET Core Identity with database sessions
- [x] Define Admin and Employee roles and restrict admin-only endpoints
- [x] Implement login, logout, and current-user endpoints
- [x] Ensure a deactivated employee can't sign in or use an existing session
- [x] Build the client's login page and route protection (redirect unauthenticated users)

## Phase 4: Staff Management

- [x] Hide Admin-only routes from Employees on the client (no Admin-only routes exist yet, so this was deferred from Phase 3)
- [x] Implement endpoints to list staff, create, edit, and deactivate — list (`GET /api/staff?role=`, active staff only; `role` narrows to staff of that job title, used by the shift form's assignee picker), create, edit (`PUT /api/staff/{id}`, optional password change) and deactivate (`POST /api/staff/{id}/deactivate`, a soft delete; refuses the Admin account)
- [x] Creating a staff member also creates their linked login account
- [x] Deactivating a staff member disables their login, unassigns their future shifts, and preserves their past shift assignments; deactivated staff are hidden from every staff endpoint — and excluded from assignment options, since the shift form's assignee picker uses the active-only `GET /api/staff` and the server rejects inactive assignees
- [x] Deactivation also bumps the Identity `SecurityStamp` (`UserManager.UpdateSecurityStampAsync`) in the same transaction, so an already-issued cookie is rejected instead of staying valid until it expires (security review finding #5) — enforced on every request by `ActiveSessionValidator`, which also checks `Staff.IsActive`; the 30s `ValidationInterval` now only governs role-claim refreshes
- [x] Build the Staff List page
- [x] Build the Add/Edit Staff form and a "Deactivate" action (never "Delete") — `StaffForm` in a `Modal` and a reusable `ActionDialog` alert dialog (confirm/delete variants), opened from the Staff page header and each row's edit/deactivate buttons (no deactivate button on the Admin row)
- [x] Every Admin-only page added here must be backed by a server-side Admin-gated endpoint — the client's `RequireRole`/nav-hiding checks are cosmetic only and must never be the sole enforcement (security review finding #8) — the only Admin page (`/users`) is served entirely by `StaffController`, which is gated at class level with `[Authorize(Roles = nameof(Role.Admin))]`, so every staff endpoint returns 403 to Employees; covered by `e2e/tests/authorization-api.spec.ts` (including a forged Admin role in sessionStorage and the Manager job title)
- [x] Add a 401 interceptor to the client's `apiFetch` that clears the cached user from sessionStorage and redirects to `/login` on a revoked/expired session (security review finding #8) — `setUnauthorizedHandler` in `api/client.ts`, plus a background `/me` check on load in `AuthProvider` so pages with no API calls also notice a revoked session

## Phase 5: Shift Scheduling and Assignment

- [x] Implement an endpoint to list a week's shifts — `GET /api/shifts?weekStart=` (`ShiftsController`/`ShiftService`, Admin-only) returns the Monday-start week in restaurant time, with dates/times already converted to `RestaurantOptions.TimeZoneId`
- [x] Implement create, edit, and delete for shifts, rejecting shifts created in the past — `POST`/`PUT`/`DELETE /api/shifts` (`ShiftsController`), restaurant-local `date`/`startTime`/`endTime`, an end before the start runs past midnight, DST-gap times rejected, `ShiftAlreadyStarted` guarded on edit/delete
- [x] Implement assign/unassign, enforcing on the server that the staff member's role matches the shift and that they have no overlapping shift — and that they're active (deactivated staff must not be offered or accepted as assignees) — enforced on create (role match, active, no overlap → 409, staff row locked `FOR UPDATE`) and on the standalone assign/unassign endpoints (`ShiftsController`)
- [x] Build the Weekly Schedule page with week navigation — `/schedule` (`SchedulePage`) with prev/this/next week and a 7-day grid
- [x] Build the Create/Edit Shift form and assignment UI, displaying validation errors returned by the server — `ShiftForm` with an assignee picker limited to active staff of the shift's role, showing server 400/409 messages; edit mode implemented alongside create
- [ ] Keep every mutating shift endpoint strictly JSON-bodied (no HTML-form-postable endpoints); revisit anti-forgery tokens if that ever changes — `SameSite=Lax` alone is a thin CSRF defense (security review finding #7) — so far `ShiftsController` is `[FromBody]`-only (form posts get 415)

## Phase 6: Employee Schedule

- [x] Implement an endpoint that returns only the authenticated employee's own shifts — resolve the staff ID from the authenticated cookie principal, never from a caller-supplied query parameter or route value, to avoid one employee reading another's schedule (BOLA; security review finding, Phase 6 note) — `MyShiftsController`, staff ID resolved via `userManager.GetUserAsync(User)`
- [x] Build the "My Shifts" page for Employees, using the same week-navigation pattern as the admin schedule — `MyShiftsPage`, covered by `e2e/tests/shifts-mine-api.spec.ts` and `my-shifts-ui.spec.ts`
- [x] Route Employees to "My Shifts" as their landing page — `router.tsx` gates `/my-shifts` behind `RequireRole role="Employee"`; `LandingRedirect` sends non-Admins there

## Phase 7: Testing and Responsive UI

- [x] Add server integration tests for: Admin authorization, Employee data isolation, staff deactivation, overlapping-shift prevention, and staff-role/shift-role matching — `server.Tests` (xUnit), see `CLAUDE.md`
- [x] Add focused frontend tests for key components and flows — vitest component tests (`*.test.tsx`/`*.test.ts`) covering Modal, ActionDialog, WeekNav, ShiftCard, WeekGrid, StaffForm, StaffTable, UsersPage, ShiftForm, AuthProvider, LandingRedirect, `api/client`, etc.
- [x] Make the Staff List, Weekly Schedule, and forms responsive across mobile and desktop — `@media` queries across UsersPage, MyShiftsPage, SchedulePage, StaffTable, StaffForm, WeekGrid, PageHeader, Modal, ActionDialog, NavBar, ShiftForm, `index.css`
- [x] Add an integration test covering deactivate → reuse of the old cookie → expect 401, to confirm the Phase 4 `SecurityStamp` fix actually invalidates the session (security review finding #5) — `e2e/tests/session-revocation.spec.ts`, via `bumpSecurityStamp` asserting `probeMe` flips 200→401

## Phase 8: Docker and Deployment

- [ ] Optimize the `server` and `client` Dockerfiles for production
- [ ] Configure production environment variables and deployment settings
- [ ] Set `AllowedHosts` to the real production host instead of `"*"` (security review finding #9)
- [ ] Add `.gitignore` patterns for secrets (`.env*`, `appsettings.*.local.json`) and source the production connection string from user-secrets/environment variables rather than a committed file (security review finding #9)
- [ ] Add `app.UseHttpsRedirection()` and forwarded-headers configuration (`UseForwardedHeaders`) once real TLS termination/reverse-proxy config exists — deferred from the cookie `SecurePolicy`/`UseHsts` fix because enabling it without a proxy or `ASPNETCORE_HTTPS_PORT` config would break the app (security review finding #3/#4)
- [ ] Bump `AspNetCore.HealthChecks.NpgSql` off its current 9.0.0 pin to a version matching the .NET 10 / Npgsql 10 stack (security review finding #9)
- [ ] Revisit `isPersistent: true` on login (`AuthService.LoginAsync`) — a shared front-of-house terminal is a poor fit for a session that survives browser close; consider `isPersistent: false` or a "remember me" flag (security review finding #9)
- [ ] Consider mitigating the login timing side-channel where a missing email short-circuits before the password hash check (`AuthService.LoginAsync`) — low priority since staff emails aren't secret, but a user-enumeration oracle (security review finding #9)
- [ ] Document both Docker and independent frontend startup commands
- [ ] Run the final application walkthrough in the Dockerized environment