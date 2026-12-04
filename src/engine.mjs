export const purchases = [
  { id: "RL-10482", merchant: "Studio North", detail: "Design essentials", amount: 500000, date: "Today, 09:40", initials: "SN" },
  { id: "RL-10317", merchant: "Cloudline Travel", detail: "Rail reservation", amount: 248000, date: "Yesterday, 18:26", initials: "CT" },
  { id: "RL-10194", merchant: "Paperplane Books", detail: "Online order", amount: 129900, date: "Yesterday, 11:05", initials: "PB" },
];

export class AppError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function audit(state, event, now) {
  state.events.unshift({ ...event, at: new Date(now).toISOString() });
  state.events.length = Math.min(state.events.length, 30);
}

export function initialState(now) {
  const state = { revision: 0, phase: "ready", lock: null, balance: 6248000, events: [], recent: [] };
  audit(state, { type: "ready", title: "Sandbox account ready", detail: "Choose a purchase to start refund protection." }, now);
  return state;
}

function resolveRefund(state, scenario, now) {
  if (state.phase !== "protected") throw new AppError(409, "Start a refund lock to test an incoming event.");
  const lock = state.lock;
  const original = purchases.find(purchase => purchase.id === lock.purchaseId);
  // These provider events are constructed on the server. The scenario selector never supplies bank fields.
  const event = {
    purchaseId: scenario === "unrelated" ? "OTHER-TRANSFER" : original.id,
    amount: scenario === "unrelated" ? 10000 : original.amount,
    currency: "INR",
    direction: "credit",
    settlement: scenario === "pending" ? "pending" : "settled",
  };
  const matches = event.direction === "credit" && event.settlement === "settled" &&
    event.purchaseId === lock.purchaseId && event.currency === lock.currency && event.amount === lock.amount;
  if (matches) {
    state.balance += event.amount;
    state.phase = "refunded";
    state.lock.completedAt = new Date(now).toISOString();
    audit(state, {type: "verified", title: "Refund verified. Protection released.", detail: "A settled credit matched the original purchase, amount and currency.", amount: event.amount}, now);
    return;
  }
  if (event.settlement === "settled") state.balance += event.amount;
  const pending = event.settlement === "pending";
  audit(state, pending
    ? {type: "review", title: "Refund is pending", detail: "The matching credit has not settled. Protection stays active."}
    : {type: "review", title: "Unrelated credit received", detail: "The credit did not match the selected purchase. Protection stays active.", amount: event.amount}, now);
}

export function applyCommand(current, command, now) {
  if (!command || typeof command !== "object" || !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/.test(command.id ?? "") ||
      !Number.isSafeInteger(command.revision) || command.revision < 0) {
    throw new AppError(400, "The request is incomplete.");
  }
  const fingerprint = JSON.stringify([command.action, command.purchaseId, command.scenario]);
  const previous = current.recent.find(entry => entry.id === command.id);
  if (previous) {
    if (previous.fingerprint !== fingerprint) throw new AppError(409, "This request ID was already used for a different action.");
    return current;
  }
  if (current.revision !== command.revision) throw new AppError(409, "The sandbox changed. Review the latest account state.");
  const state = command.action === "reset" ? initialState(now) : structuredClone(current);
  switch (command.action) {
    case "activate": {
      if (state.phase === "protected") throw new AppError(409, "This account already has an active lock.");
      const purchase = purchases.find(item => item.id === command.purchaseId);
      if (!purchase) throw new AppError(400, "Select a valid purchase.");
      const previouslyRefunded = state.refunded ?? [];
      if (previouslyRefunded.includes(purchase.id)) throw new AppError(409, "This purchase has already been refunded.");
      state.phase = "protected";
      state.lock = { purchaseId: purchase.id, merchant: purchase.merchant, amount: purchase.amount, currency: "INR", startedAt: new Date(now).toISOString() };
      audit(state, {type: "protected", title: "Refund protection activated", detail: purchase.merchant + " · " + purchase.id}, now);
      break;
    }
    case "outgoing": {
      const amount = 500000;
      if (state.phase === "protected") {
        audit(state, {type: "blocked", title: "Outgoing transfer blocked", detail: "New outgoing transfers are paused during refund protection.", amount}, now);
        break;
      }
      if (state.balance < amount) throw new AppError(409, "The demo account has insufficient funds.");
      state.balance -= amount;
      audit(state, {type: "sent", title: "Simulated transfer sent", detail: "No active refund lock was in place.", amount}, now);
      break;
    }
    case "refund":
      if (!["match", "unrelated", "pending"].includes(command.scenario)) throw new AppError(400, "Select a valid refund scenario.");
      resolveRefund(state, command.scenario, now);
      if (state.phase === "refunded") state.refunded = [...(state.refunded ?? []), state.lock.purchaseId];
      break;
    case "reset":
      break;
    default:
      throw new AppError(400, "Unknown sandbox action.");
  }
  state.revision = current.revision + 1;
  state.recent = [{ id: command.id, fingerprint }, ...current.recent].slice(0, 20);
  return state;
}

export function publicState(state) {
  const { recent, ...visible } = state;
  return { ...visible, purchases };
}
