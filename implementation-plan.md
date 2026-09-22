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
- [ ] Implement endpoints to list staff (search by name, filter by role), create, edit, and deactivate
- [x] Creating a staff member also creates their linked login account
- [ ] Deactivating a staff member disables their login, unassigns their future shifts, excludes them from assignment options, and preserves their past shift assignments
- [ ] Build the Staff List page with search and role filter
- [ ] Build the Add/Edit Staff form and a "Deactivate" action (never "Delete")

## Phase 5: Shift Scheduling and Assignment

- [ ] Implement an endpoint to list a week's shifts, filterable by staff member, staff role, and assignment status
- [ ] Implement create, edit, and delete for shifts, rejecting shifts created in the past
- [ ] Implement assign/unassign, enforcing on the server that the staff member's role matches the shift and that they have no overlapping shift
- [ ] Build the Weekly Schedule page with week navigation and the filter controls
- [ ] Build the Create/Edit Shift form and assignment UI, displaying validation errors returned by the server

## Phase 6: Employee Schedule

- [ ] Implement an endpoint that returns only the authenticated employee's own shifts
- [ ] Build the "My Shifts" page for Employees, using the same week-navigation pattern as the admin schedule
- [ ] Route Employees to "My Shifts" as their landing page, with no staff filter controls

## Phase 7: Testing and Responsive UI

- [ ] Add server integration tests for: Admin authorization, Employee data isolation, overlapping-shift prevention, and staff-role/shift-role matching
- [ ] Add focused frontend tests for key components and flows
- [ ] Make the Staff List, Weekly Schedule, and forms responsive across mobile and desktop
- [ ] Add server integration tests for Admin authorization, Employee data isolation, staff deactivation, overlapping-shift prevention, and staff-role/shift-role matching

## Phase 8: Docker and Deployment

- [ ] Optimize the `server` and `client` Dockerfiles for production
- [ ] Configure production environment variables and deployment settings
- [ ] Document both Docker and independent frontend startup commands
- [ ] Run the final application walkthrough in the Dockerized environment