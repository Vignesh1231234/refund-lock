import test from "node:test";
import assert from "node:assert/strict";
import {createApi} from "../src/api.mjs";

const endpoint = "https://refund-lock.example/api/session";

function setup() {
  const rows = new Map();
  const handle = createApi({
    read: async id => rows.get(id),
    create: async (id, state) => {
      if (!rows.has(id)) rows.set(id, state);
      return rows.get(id);
    },
    update: async (id, revision, state) => {
      if (rows.get(id).revision !== revision) return false;
      rows.set(id, state);
      return true;
    },
  });
  async function start() {
    const response = await handle(new Request(endpoint));
    const cookie = response.headers.get("set-cookie").split(";")[0];
    return {cookie, state: await response.json()};
  }
  function mutation(cookie, command, origin = new URL(endpoint).origin) {
    return handle(new Request(endpoint, {method: "POST", headers: {
      cookie, origin, "Content-Type": "application/json",
    }, body: JSON.stringify(command)}));
  }
  return {start, mutation};
}

test("only the matching settled refund can lift protection", async () => {
  const { start, mutation } = setup();
  const { cookie, state } = await start();
  let revision = state.revision;
  async function run(action, details) {
    const result = await mutation(cookie, {id: crypto.randomUUID(), revision, action, ...details});
    assert.equal(result.status, 200);
    const body = await result.json();
    revision = body.revision;
    return body;
  }
  const locked = await run("activate", {purchaseId: "RL-10482"});
  assert.equal(locked.phase, "protected");
  const blocked = await run("outgoing");
  assert.equal(blocked.balance, locked.balance);
  assert.equal(blocked.events[0].type, "blocked");
  assert.equal((await run("refund", {scenario: "pending"})).phase, "protected");
  assert.equal((await run("refund", {scenario: "unrelated"})).phase, "protected");
  const settled = await run("refund", {scenario: "match"});
  assert.equal(settled.phase, "refunded");
  assert.equal(settled.balance, locked.balance + 10000 + 500000);
  assert.equal((await run("outgoing")).events[0].type, "sent");
});

test("stale and concurrent requests cannot mutate a newer state twice", async () => {
  const { start, mutation } = setup();
  const { cookie } = await start();
  const command = {id: crypto.randomUUID(), revision: 0, action: "outgoing"};
  const different = {...command, id: crypto.randomUUID()};
  const results = await Promise.all([mutation(cookie, command), mutation(cookie, different)]);
  assert.deepEqual(results.map(result => result.status).sort(), [200, 409]);
  const winner = results[0].ok ? command : different;
  const retried = await mutation(cookie, winner);
  assert.equal(retried.status, 200);
  const state = await retried.json();
  assert.equal(state.revision, 1);
  assert.equal(state.events.filter(event => event.type === "sent").length, 1);
  const reused = await mutation(cookie, {...winner, action: "reset"});
  assert.equal(reused.status, 409);
});

test("independent sessions stay isolated and foreign-origin writes are rejected", async () => {
  const { start, mutation } = setup();
  const first = await start();
  const second = await start();
  const lock = {id: crypto.randomUUID(), revision: 0, action: "activate", purchaseId: "RL-10482"};
  assert.notEqual(first.cookie, second.cookie);
  assert.equal((await mutation(first.cookie, lock, "https://other.example")).status, 403);
  assert.equal((await mutation(first.cookie, lock)).status, 200);
  const secondResult = await mutation(second.cookie, {...lock, action: "outgoing"});
  assert.equal((await secondResult.json()).events[0].type, "sent");
});
