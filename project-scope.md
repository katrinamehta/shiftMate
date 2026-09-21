## Problem
Restaurant managers often manage staff and shifts manually, making it difficult to keep employee information organized and clearly see who is scheduled to work.

## Solution
Build a simple staff scheduling system that allows restaurant managers to manage staff members, create shifts, and assign shifts through a responsive web interface.

## Features
- Sign in as an Admin or Employee
- View a list of staff members
- Search staff by name and filter by role
- Add, edit, and deactivate staff members
- Create, edit, and delete shifts
- Assign or unassign staff members from shifts
- View shifts in a weekly schedule
- Filter shifts by employee, staff role, or assignment status
- Filter the weekly schedule by staff member, staff role, or assignment status
- Allow Employees to view their own shifts
- Responsive interface for mobile and desktop  

Scheduling is scoped to a single restaurant location.

## Shift Statuses
- Unassigned: The shift has not been assigned to a staff member.
- Assigned: The shift has been assigned to a staff member.

The status is determined by whether the shift has an assigned staff member rather than stored as a separate field. Call-outs, cancellations, completed-shift tracking, and other workflow statuses are out of scope for v1. A manager can delete a shift outright if it's no longer needed.

## Scheduling Rules
- Shifts are displayed one week at a time, with navigation between weeks.
- Shifts cannot be created in the past.
- A staff member cannot be assigned to overlapping shifts.
- A staff member’s role must match the shift’s assigned role.
  
## User Roles
- **Admin**: Can create and manage staff members, create/edit/delete shifts, and assign or reassign staff.
- **Employee**: Can sign in and view only their own assigned shifts. Employees automatically see only their own shifts, so they need no staff filters.


## Staff Roles
- Server
- Cook
- Manager

Each staff member has exactly one staff role (not multiple).

## Staff Information
Each staff member has:
- Name
- Staff role (single)
- Phone number (validated format)
- Email address (required — also used as the login for their linked employee account)
