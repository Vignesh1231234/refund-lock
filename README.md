# Refund Lock

Refund Lock is a simulated INR banking workspace. Pick a previous purchase, activate protection, and send transaction events to see how the account responds.

| Event | Outcome with protection active |
| --- | --- |
| Outgoing transfer | Blocked, with no debit |
| Different settled credit | Credit is recorded and protection stays active |
| Matching, pending credit | Protection stays active and the balance is unchanged |
| Matching, settled credit | The refund is credited and protection is released |

## Local development

Install Node.js 22.13 or later, then run `npm test` and `npm run dev`. Open the URL printed by the server. No npm dependencies, API keys, or bank connection are required. The local server uses SQLite and the hosted Worker uses D1 with the same persistence interface. `npm run build` creates the Worker under `dist/server/`.

The account balance uses integer paise. Each sandbox uses a cookie-scoped database record, with an atomic revision check on writes and recent request IDs for replay safety. The server constructs transaction fixtures and calculates its decisions independently of the UI.

## Scope

All transactions are simulated. The browser can request scenarios because this demo has no real funds. A banking implementation would require bank authentication, authenticated settlement events, payment-rail enforcement, an independently verified way to exit protection, appropriate account recovery, and operational review. This implementation does not connect to or control a real bank account. The audit log is a rolling demo history.
