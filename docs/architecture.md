# Refund Lock architecture

## Request flow

```mermaid
flowchart LR
    UI[Web dashboard] --> API[Session API]
    API --> Engine[Refund rules]
    API --> Store[(SQLite or D1)]
    Engine --> Audit[Account state and activity log]
    Audit --> API
```

- `public/` contains the dashboard and simulator.
- `src/engine.mjs` applies commands to the account state and records each decision.
- `src/api.mjs` validates requests, scopes them to a session cookie, and writes state using an atomic revision check.
- `scripts/local.mjs` runs the local HTTP server with SQLite. `scripts/build.mjs` packages the same application logic for Cloudflare Workers.
- `drizzle/0000_sessions.sql` defines the session storage shared by both environments.

## API

| Endpoint | Behavior |
| --- | --- |
| `GET /api/session` | Creates or retrieves the cookie-scoped sandbox account. |
| `POST /api/session` | Applies an `activate`, `outgoing`, `refund`, or `reset` command. Requires the current revision and a unique request ID. |
| `GET /api/health` | Reports HTTP service readiness. |

A repeated request ID with the same action returns the existing state without applying the action again. A stale revision returns HTTP 409. The database checks the revision in the update statement, so simultaneous requests cannot both overwrite the same account state.

## Deploy the sandbox

Run `npm run build`, use `dist/server/index.js` as the Cloudflare Worker entry point, and bind a D1 database as `DB`. Apply the SQL migration to that database. The app serves its HTML, CSS, and JavaScript from the Worker. The GitHub repository can also run entirely locally with Node.js.

## Before a banking integration

The simulator builds its settlement events from fixtures on the server. A real integration would need authenticated payment-rail events, bank-side identity and transfer enforcement, event replay protection over the provider’s retention period, a verified way to exit a lock, and an operational review. Its activity log would need durable audit retention beyond the rolling demo history.
