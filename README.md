# ShiftMate

Staff scheduling system for a single restaurant location. See `project-scope.md` for the feature spec and `implementation-plan.md` for build status.

## Running the app

```
docker compose up --build
```

This starts Postgres, the API (http://localhost:8080), and the client (http://localhost:5173) with demo data seeded automatically.

The client and server can also be run independently — see `CLAUDE.md` for those commands.

## Demo credentials

Docker Compose enables `SeedDemoData` for local evaluation, so a demo Admin account is created automatically on startup:

| Email | Password |
| --- | --- |
| `manager@shiftmate.com` | `Admin123!` |

This setting is disabled outside local/evaluation environments — a deployed Production instance will not seed this account unless `SeedDemoData` is explicitly set.

## End-to-end tests (Playwright)

E2E tests run against a dedicated `shiftmate_test` database so they never touch dev data.

```
docker compose up db-test        # start the isolated test Postgres (port 5434)
cd e2e
npm install
npx playwright install
npm test                         # NOT `npx playwright test` — see note below
```

`npm test` first applies pending EF Core migrations to `shiftmate_test` (the `migrate:test` script), then runs Playwright, which auto-starts the server (http://localhost:5169, pointed at `db-test` via env vars) and client (http://localhost:5174) before any tests run. Use `npm test`, not `npx playwright test` directly, or migrations will be skipped. See `e2e/playwright.config.ts` and `e2e/package.json`.
