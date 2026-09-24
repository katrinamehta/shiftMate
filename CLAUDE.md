# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

ShiftMate is a staff scheduling system for a single restaurant location. See `project-scope.md` for the full feature spec and business rules (shift statuses, scheduling rules, roles). See `project-scope.md` for the feature specification and `implementation-plan.md` for the phased implementation approach.

All planned implementation phases are complete. Consult the current README, project scope, and tests before making further changes.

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
```

### Server tests (`/server.Tests` — xUnit, sibling of `/server`)

```
docker compose up -d db-test                              # tests need the test database
dotnet test server.Tests/ShiftMate.Server.Tests.csproj    # run from the repo root
```

### End-to-end tests (`/e2e` — Playwright)

Setup commands, the `npm test` vs `npx playwright test` distinction, and the suite's design (global setup, storageState/sessionStorage seeding, rate-limit considerations) are documented in `.claude/agents/e2e-test-writer.md` — check there before writing or running e2e tests.

### Full stack (Docker Compose)

```
docker compose up --build
```

Runs `db` (Postgres 16), `server` (http://localhost:8080), and `client` (http://localhost:5173) with bind-mounted source for live editing. The client and server can also be run independently of Docker (see above) — the server's local connection string in `appsettings.Development.json` points at `localhost:5433`, matching the exposed `db` port. The client's `.env.development` targets the standalone API (`localhost:5068`); Docker Compose overrides it with `VITE_API_URL=http://localhost:8080`, since process env takes priority over `.env` files.

## Architecture

- **Client and server are fully decoupled**: React SPA calls the API over HTTP with credentials (cookie-based auth), configured via CORS in `Program.cs` (`Cors:ClientOrigin`) and `VITE_API_URL` on the client side.
- **Auth**: ASP.NET Core Identity with cookie-based sessions (not tokens). Each `Staff` record links one-to-one with an Identity user, which remains the source of truth for email/login credentials. Note two separate role concepts: the Identity **Auth Role** (`Admin`/`Employee`, gates access) vs. the **StaffRole** job title (`Server`/`Cook`/`Manager`, descriptive only).
- **Data model**: `Staff` (name, role, phone, active status) and `Shift` (start/end time, required role, zero-or-one assigned staff member). Shift status (Assigned/Unassigned) is derived, never stored. Business rules to enforce server-side: no overlapping shifts per staff member, staff role must match shift role, shifts can't be created in the past, deactivating staff unassigns future shifts but preserves past ones.
- **Single-location scope**: scheduling logic assumes one restaurant and one configured timezone (used for schedule dates and past-shift checks) — no multi-tenant/location concerns.
- **EF Core + Npgsql** against PostgreSQL; EF Core and Npgsql provide PostgreSQL persistence through `AppDbContext` in `server/Data`.
- **Rate limiting**: Production-only, configured in `Program.cs` — a per-IP global limiter (100 req/min) plus a stricter limiter on `POST /api/auth/login` (5 req/min). Development and the E2E `Testing` setup are intentionally left unthrottled.

## Documentation lookups

This stack pins recent/bleeding-edge versions (.NET 10, React 19, Vite 8, React Router 7, EF Core 10, Npgsql 10). Use the Context7 MCP server (`resolve-library-id` then `query-docs`) to check current APIs for these before relying on training data, especially for EF Core/Npgsql migration APIs, ASP.NET Core Identity configuration, and React Router 7 routing patterns — these have changed meaningfully across recent major versions.
