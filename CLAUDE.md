# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

ShiftMate is a staff scheduling system for a single restaurant location. See `project-scope.md` for the full feature spec and business rules (shift statuses, scheduling rules, roles) and `implementation-plan.md` for the phased build plan and current progress — check it before starting work to know what's already built vs. still planned. `tech-stack.md` lists the chosen stack.

The project is past scaffolding: Phases 1–3 (data model, auth, client login) are done and Phase 4 (Staff Management) is underway. See `implementation-plan.md` for exact status before starting work.

## Commands

### Client (`/client` — React + TypeScript + Vite)

```
npm install       # install dependencies
npm run dev       # start dev server (http://localhost:5173)
npm run build     # tsc -b && vite build
npm run lint      # oxlint
npm run preview   # preview production build
npm test          # vitest run — component tests (src/**/*.test.tsx, jsdom + React Testing Library)
npm run test:watch # re-run tests on file changes
npm run test:ui    # browser dashboard for writing/debugging tests (port 5175; opens with a session token)
```

### Server (`/server` — ASP.NET Core Web API, .NET 10)

```
dotnet run                          # run locally (http://localhost:5068)
dotnet build                        # build
dotnet ef migrations add <Name>     # add an EF Core migration (once models exist)
dotnet ef database update           # apply migrations manually if needed — Program.cs also auto-applies pending migrations on startup
dotnet test server.Tests            # run server unit tests (xUnit; needs db-test running, see docker-compose.yml)
```

### End-to-end tests (`/e2e` — Playwright)

Setup commands, the `npm test` vs `npx playwright test` distinction, and the suite's design (global setup, storageState/sessionStorage seeding, rate-limitonsiderations) are documented in `.claude/agents/e2e-test-writer.md` — check there before writing or running e2e tests.

### Full stack (Docker Compose)

```
docker compose up --build
```

Runs `db` (Postgres 16), `server` (http://localhost:8080), and `client` (http://localhost:5173) with bind-mounted source for live editing. The client and server can also be run independently of Docker (see above) — the server's local connection string in `appsettings.Development.json` points at `localhost:5432`, matching the exposed `db` port.

## Architecture

- **Client and server are fully decoupled**: React SPA calls the API over HTTP with credentials (cookie-based auth), configured via CORS in `Program.cs` (`Cors:ClientOrigin`) and `VITE_API_URL` on the client side.
- **Auth**: ASP.NET Core Identity with cookie-based sessions (not tokens). Each `Staff` record links one-to-one with an Identity user, which remains the source of truth for email/login credentials. Note two separate role concepts: the Identity **Auth Role** (`Admin`/`Employee`, gates access) vs. the **StaffRole** job title (`Server`/`Cook`/`Manager`, descriptive only).
- **Data model**: `Staff` (name, role, phone, active status) and `Shift` (start/end time, required role, zero-or-one assigned staff member). Shift status (Assigned/Unassigned) is derived, never stored. Business rules to enforce server-side: no overlapping shifts per staff member, staff role must match shift role, shifts can't be created in the past, deactivating staff unassigns future shifts but preserves past ones.
- **Single-location scope**: scheduling logic assumes one restaurant and one configured timezone (used for schedule dates and past-shift checks) — no multi-tenant/location concerns.
- **EF Core + Npgsql** against PostgreSQL; `AppDbContext` in `server/Data` is where `DbSet`s will be added as models are introduced.
- **Rate limiting**: Production-only, configured in `Program.cs` — a per-IP global limiter (100 req/min) plus a stricter limiter on `POST /api/auth/login` (5 req/min). Development and the E2E `Testing` setup are intentionally left unthrottled.

## Documentation lookups

This stack pins recent/bleeding-edge versions (.NET 10, React 19, Vite 8, React Router 7, EF Core 10, Npgsql 10). Use the Context7 MCP server (`resolve-library-id` then `query-docs`) to check current APIs for these before relying on training data, especially for EF Core/Npgsql migration APIs, ASP.NET Core Identity configuration, and React Router 7 routing patterns — these have changed meaningfully across recent major versions.
