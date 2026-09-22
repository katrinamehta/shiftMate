# ShiftMate

Staff scheduling system for a single restaurant location. See `project-scope.md` for the feature spec and `implementation-plan.md` for build status.

## Running the app

```
docker compose up --build
```

This starts Postgres, the API (http://localhost:8080), and the client (http://localhost:5173) with demo data seeded automatically.

The client and server can also be run independently — see `CLAUDE.md` for those commands.

## Demo credentials

`docker compose up` and local `dotnet run` (Development environment) both seed a demo Admin account on startup:

| Email | Password |
| --- | --- |
| `manager@shiftmate.com` | `Admin123!` |

Seeding is idempotent (safe to restart) and gated by the `SeedDemoData` configuration flag, which defaults to `false` and is only enabled for Development environments — a deployed Production instance will not seed this account unless `SeedDemoData` is explicitly set.
