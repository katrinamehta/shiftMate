# Implementation Plan

## 1. Project Setup

- Create the React/TypeScript client and ASP.NET Core API.
- Configure PostgreSQL, EF Core, Docker, and Docker Compose.

## 2. Authentication and Authorization

- Add cookie-based authentication with Admin and Employee roles.
- Protect Admin routes and provide Employee access to My Shifts.

## 3. Staff Management

- Allow Admins to view, add, edit, and deactivate staff members.
- Link each staff member to an Employee login account.

## 4. Shift Scheduling

- Allow Admins to create, edit, delete, assign, and unassign shifts.
- Enforce role matching, active-staff, time, and overlap rules.
- Display shifts in a weekly schedule.

## 5. Employee Schedule

- Allow Employees to view only their own shifts.
- Reuse the weekly schedule in read-only mode.

## 6. Testing and Submission

- Add backend, component, and end-to-end tests.
- Verify Docker startup and demo data.
- Document setup, approach, and limitations in the README.

## Key Decisions

- Single restaurant/location
- One employee per shift
- Admin and Employee access roles are separate from staff job roles
- PostgreSQL with Entity Framework Core
- Search, filtering, notifications, availability, and shift swaps are outside v1