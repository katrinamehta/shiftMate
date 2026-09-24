# ShiftMate

Staff scheduling system for a single restaurant location. See `project-scope.md` for the feature spec and `implementation-plan.md` for build status.

## Prerequisites

- Docker Desktop (for the full stack)
- Node.js and the .NET 10 SDK only if running the client, server, or tests outside Docker

## Running the app

```
docker compose up --build
```

This starts Postgres, the API (http://localhost:8080), and the client (http://localhost:5173). On startup the server applies any pending EF Core migrations automatically (`db.Database.MigrateAsync()` in `Program.cs`), so a completely fresh `db` volume works out of the box — no manual `dotnet ef database update` step needed — then seeds demo data.

## To stop the application:
```
docker compose down
```
### Running without Docker

The client and server can also be run independently, with only Postgres in Docker:

```
docker compose up -d db          # Postgres on localhost:5433

cd server
dotnet run                       # API on http://localhost:5068 (migrates and seeds demo data)

cd client                        # in a second terminal
npm install
npm run dev                      # client on http://localhost:5173
```

## Demo credentials

Docker Compose enables `SeedDemoData` for local evaluation, so a demo Admin and Employee account are created automatically on startup:

| Email | Password | Access role | Job role |
| --- | --- | --- | --- |
| `manager@shiftmate.com` | `Admin123!` | Admin | Manager |
| `employee@shiftmate.com` | `Employee123!` | Employee | Server |

This setting is disabled outside local/evaluation environments — a deployed Production instance will not seed these accounts unless `SeedDemoData` is explicitly set.

The seed also creates one shift for Jordan Lee (Server, 5:00 PM–10:00 PM, one week out from whenever the app starts), so the admin schedule and "My Shifts" both have something to show. Seeding is idempotent — restarting on a later day won't create a second demo shift.

Navigate to the next week in the schedule to view the seeded demo shift.

## Backend and component tests

```
# Server (xUnit) — needs the test database running
docker compose up -d db-test
dotnet test server.Tests/ShiftMate.Server.Tests.csproj

# Client (Vitest + React Testing Library)
cd client
npm install
npm test
```

## End-to-end tests (Playwright)

E2E tests run against a dedicated `shiftmate_test` database so they never touch dev data.

```
docker compose up -d db-test     # start the isolated test Postgres (port 5434)
cd e2e
npm install
npx playwright install
npm test                         # NOT `npx playwright test` — see note below
```

`npm test` first applies pending EF Core migrations to `shiftmate_test` (the `migrate:test` script), then runs Playwright, which auto-starts the server (http://localhost:5169, pointed at `db-test` via env vars) and client (http://localhost:5174) before any tests run. Use `npm test`, not `npx playwright test` directly, or migrations will be skipped. See `e2e/playwright.config.ts` and `e2e/package.json`.

## Approach

A React + TypeScript client talks to an ASP.NET Core Web API backed by PostgreSQL, using cookie-based sessions. Access roles (Admin / Employee) control permissions and are kept separate from job roles (Server / Cook / Manager), which are only used to match staff to shifts. Scheduling rules — no past shifts, no overlaps, matching roles — are enforced on the server, and deactivated staff are kept for history rather than deleted. The app is covered by server unit tests, component tests, and Playwright end-to-end tests.

## Known Limitations and Tradeoffs

- **Single location, single timezone.** No multi-restaurant support; all schedule dates use one configured timezone.
- **One staff member per shift.** Needing two servers for the same slot means creating two shifts. This kept the data model and assignment rules simple.
- **No search or filtering in the UI.** Staff search and schedule filters from the initial planned scope were removed because they were not required for the assignment.
- **No self-service accounts.** There is no public registration or password reset; Admins create accounts and set passwords through the staff workflow.
- **Deactivation is one-way.** There is no reactivate action, and Admin accounts cannot be deactivated.
- **Minimal shift lifecycle.** Only Assigned / Unassigned — no call-outs, cancellations, shift swaps, availability, or notifications. Unneeded shifts are deleted outright.
- **Rate limiting is Production-only**, so it isn't observable when running locally.
- **Demo credentials are committed** for evaluation convenience; seeding is gated behind `SeedDemoData` and off outside local environments.

## AI-Assisted Development

I used Claude Code and ChatGPT throughout this assignment. AI helped me plan the work, scaffold features, write tests, troubleshoot issues, and review the implementation. I reviewed the generated code, tested the application, and made the final scope and technical decisions.

I began by creating `project-scope.md` to define the problem, requirements, assumptions, and boundaries of the application. I then used that scope to create `tech-stack.md`, documenting the selected technologies and architectural decisions, and `implementation-plan.md`, breaking the work into focused development phases.

### Tools Used

* Claude Code for implementation, refactoring, testing, and code review
* ChatGPT for scope clarification and technical decision support
* Context7 for current framework documentation
* Claude skills:

  * `frontend-design` for UI development
  * `subagent-driven-development` to divide larger phases into focused implementation and review tasks
* Custom Claude subagents:

  * `security-reviewer` to identify security risks
  * `e2e-test-writer` to create Playwright tests

### Representative Prompts

* “Create a full-stack project based on `implementation-plan.md`. Use Context7 for up-to-date documentation.”
* “Set up EF Core with PostgreSQL and connect the application to the ShiftMate database.”
* “Set up authentication with email/password and a database-backed session. Keep it minimal. No UI and ask clarifying questions.”
* “Move the authentication business logic out of the controller and into a service layer.”
* “Using the frontend-design skill, build the login page. When the user logs in, redirect them to the home page, and show the user’s name in the nav bar along with a sign out button.”
* “Build the staff list feature across the frontend and backend. It should be accessible by Admins only.”
* “Use React Hook Form with Zod for form state and client-side validation.”
* “Write component tests for the staff list using React Testing Library.”
* “Set up Playwright with a separate test database so automated tests do not modify development data.”
* “Review the codebase for security vulnerabilities.” (via the `security-reviewer` agent)
* “When a shift card is clicked, show its details in a modal. Admins can manage the shift, while Employees have read-only access.”

### Iterations and Decisions

I did not accept every AI suggestion without review. Some examples include:

* I reduced the original scope by removing search and filtering because they were not required by the assignment.
* I rejected public registration and moved account creation behind the Admin-protected staff workflow.
* I limited each shift to one staffing position to keep the v1 data model simple.
* I moved authentication logic from the controller into a service.
* I requested reusable components when repeated schedule and navigation code appeared.
* I used a separate database for Playwright tests to protect development data.
* After a security review identified hardcoded demo credentials and other concerns, I added safer demo-seeding controls, login lockout, rate limiting (Production only), secure cookie configuration, and production exception handling.
* I added backend unit tests after noticing that the initial test coverage focused mainly on the frontend and end-to-end flows.

Each phase was verified with unit, component, and Playwright tests, plus manual testing in the browser, before moving on to the next.

AI accelerated development, but I remained responsible for defining the scope, evaluating recommendations, reviewing the code, resolving issues, and verifying the final application.
