<h1 align="center">Refund Lock</h1>
<p align="center">Pause outgoing transfers while you wait for a specific refund.</p>
<p align="center">
  <a href="https://github.com/Vignesh1231234/refund-lock/actions/workflows/ci.yml"><img alt="CI status" src="https://github.com/Vignesh1231234/refund-lock/actions/workflows/ci.yml/badge.svg?branch=main"></a>
  <a href="https://nodejs.org/"><img alt="Node.js 22.13+" src="https://img.shields.io/badge/Node.js-22.13%2B-5FA04E?style=flat-square&amp;logo=nodedotjs&amp;logoColor=white"></a>
  <img alt="SQLite locally" src="https://img.shields.io/badge/Local%20storage-SQLite-156B8A?style=flat-square&amp;logo=sqlite&amp;logoColor=white">
  <img alt="Cloudflare Workers and D1 for hosting" src="https://img.shields.io/badge/Hosted%20backend-Workers%20%2B%20D1-F38020?style=flat-square&amp;logo=cloudflare&amp;logoColor=white">
  <img alt="Simulated funds only" src="https://img.shields.io/badge/Environment-Sandbox-6D4FC4?style=flat-square">
</p>

<img src="./docs/refund-lock-flow.svg" width="960" alt="Refund Lock lifecycle. Select an original purchase, block outgoing transfers while the refund is pending, and release the lock when the matching credit settles.">

## Why Refund Lock exists

A scammer says you’re getting a ₹5,000 refund and asks you to approve a payment. The screen actually sends ₹5,000. Refund Lock demonstrates how a bank could pause new outgoing transfers while you expect money back from a specific purchase.

**A settled refund releases the lock only when its purchase reference, amount, and currency match.** An unrelated credit or pending refund keeps protection active. This project uses simulated funds and has no bank connection.

## Run it locally

Requires [Node.js 22.13 or newer](https://nodejs.org/). The sandbox runs without third-party npm dependencies or API keys.

```bash
git clone https://github.com/Vignesh1231234/refund-lock.git
cd refund-lock
npm run dev
```

Open [http://127.0.0.1:8793](http://127.0.0.1:8793). The app creates a local SQLite database on first run.

## Try the refund flow

1. Choose **Studio North** and activate the lock for the ₹5,000 purchase.
2. Run the scenarios in order. The balance and activity log update after each event.

| Scenario | Expected result |
| --- | --- |
| **Outgoing payment** | The transfer is blocked and the balance stays unchanged. |
| **Unrelated credit** | The account receives the credit and the lock stays active. |
| **Pending refund** | The lock stays active until the refund settles. |
| **Matching refund** | The refund is credited and outgoing transfers become available. |

Choose **Reset demo** to start over.

## How it’s built

- **Web interface** with purchase selection, live account state, a transaction simulator, and a rolling activity log.
- **Server-side rules** decide whether to block a transfer or release a lock. The browser selects a scenario and the server supplies the simulated transaction fields.
- **Persistent sessions** use SQLite locally and Cloudflare D1 in the hosted Worker. Balances use integer paise. Revision checks and request IDs guard against concurrent writes and duplicate effects.

Read the [architecture and deployment notes](./docs/architecture.md) for the API, storage model, and requirements for a real banking integration.

## Tests and build

```bash
npm test
npm run build
```

The tests cover the refund lifecycle, concurrent requests, duplicate submissions, session isolation, and cross-origin writes. The build puts the Worker entry point at `dist/server/index.js`.
