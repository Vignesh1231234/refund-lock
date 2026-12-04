const select = selector => document.querySelector(selector);
const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const clock = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", second: "2-digit" });
const formatMoney = paise => money.format(paise / 100);
const picker = select("#picker");
const confirm = select("#confirm");
const simulatorButtons = [...document.querySelectorAll(".scenario")];
const reset = select("#reset");
const activate = select("#activate");
let state;
let busy = false;
let selected;

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function notice(message = "", isError = false) {
  const region = picker.open && isError ? select("#picker-error") : select("#notice");
  region.textContent = message;
  region.hidden = !message;
  region.classList.toggle("error", isError);
}

function renderEvents() {
  const icon = { ready: "·", protected: "●", blocked: "×", review: "≈", verified: "✓", sent: "−" };
  const rows = state.events.map(event => {
    const row = element("li", "event");
    const mark = element("span", "event-icon " + event.type, icon[event.type]);
    mark.setAttribute("aria-hidden", "true");
    const content = element("div");
    content.append(element("strong", "", event.title), element("small", "", event.detail));
    const meta = element("div", "event-meta");
    if (event.amount !== undefined) meta.append(element("strong", "", formatMoney(event.amount)));
    const timestamp = element("time", "", clock.format(new Date(event.at)));
    timestamp.dateTime = event.at;
    meta.append(timestamp);
    row.append(mark, content, meta);
    return row;
  });
  select("#events").replaceChildren(...rows);
  select("#event-count").textContent = state.events.length + (state.events.length === 1 ? " event" : " events");
}

function updateControls() {
  const locked = state?.phase === "protected";
  const canActivate = state?.purchases.some(purchase => !state.refunded?.includes(purchase.id));
  activate.disabled = !state || busy || locked || !canActivate;
  reset.disabled = !state || busy;
  confirm.disabled = !selected || busy;
  for (const button of simulatorButtons) {
    button.disabled = !state || busy || (button.dataset.action === "refund" && !locked);
  }
}

function render() {
  const locked = state.phase === "protected";
  const refunded = state.phase === "refunded";
  const status = select("#lock-state");
  status.dataset.phase = state.phase;
  select("#lock-art").dataset.phase = state.phase;
  status.querySelector("span").textContent = locked ? "Protection active" : refunded ? "Refund verified" : "Ready to activate";
  select("#protection-title").textContent = locked ? "Transfers are paused" : refunded ? "Account unlocked" : "Protect a refund";
  select("#protection-detail").textContent = locked
    ? "Waiting for a settled refund from " + state.lock.merchant + " for purchase " + state.lock.purchaseId + "."
    : refunded
      ? "The refund from " + state.lock.merchant + " matched. Outgoing transfers are available again."
      : "Choose an original purchase to start a temporary transfer lock on your demo account.";
  activate.textContent = locked ? "Waiting for matching refund" : "Choose a purchase";
  select("#balance").textContent = formatMoney(state.balance);
  select("#expected").textContent = state.lock ? formatMoney(state.lock.amount) : "—";
  select("#transfer-status").textContent = locked ? "Paused" : "Available";
  select("#transfer-status").classList.toggle("paused", locked);
  renderEvents();
  updateControls();
}

async function readSession() {
  const response = await fetch("/api/session", {cache: "no-store"});
  if (!response.ok) throw new Error("Could not load the sandbox. Refresh the page to try again.");
  state = await response.json();
  render();
}

async function command(action, details = {}) {
  if (busy || !state) return false;
  busy = true;
  notice();
  select("#picker-error").hidden = true;
  updateControls();
  const body = JSON.stringify({ id: crypto.randomUUID(), revision: state.revision, action, ...details });
  const request = { method: "POST", headers: { "Content-Type": "application/json" }, body };
  try {
    let response;
    try { response = await fetch("/api/session", request); }
    catch { response = await fetch("/api/session", request); }
    const result = await response.json();
    if (!response.ok) {
      if (response.status === 409) await readSession();
      throw new Error(result.error);
    }
    state = result;
    render();
    return true;
  } catch (error) {
    notice(error.message || "Could not complete this simulation.", true);
    return false;
  } finally {
    busy = false;
    updateControls();
  }
}

function showPurchases() {
  selected = undefined;
  select("#picker-error").hidden = true;
  const choices = state.purchases.map(purchase => {
    const choice = element("div", "purchase-choice");
    const input = element("input");
    input.type = "radio";
    input.name = "purchase";
    input.id = "purchase-" + purchase.id;
    input.disabled = state.refunded?.includes(purchase.id) ?? false;
    input.addEventListener("change", () => {
      selected = purchase.id;
      updateControls();
    });
    const label = element("label");
    label.htmlFor = input.id;
    const text = element("span");
    text.append(element("strong", "", purchase.merchant), element("small", "",
      input.disabled ? "Refund verified" : purchase.detail + " · " + purchase.id));
    label.append(element("span", "scenario-icon", purchase.initials), text,
      element("strong", "", formatMoney(purchase.amount)));
    choice.append(input, label);
    return choice;
  });
  select("#purchase-list").replaceChildren(...choices);
  updateControls();
  picker.showModal();
}

activate.addEventListener("click", showPurchases);
confirm.addEventListener("click", async () => {
  if (selected && await command("activate", {purchaseId: selected})) {
    picker.close();
    simulatorButtons[0].focus();
  }
});
reset.addEventListener("click", () => command("reset"));
for (const button of simulatorButtons) {
  button.addEventListener("click", () => command(button.dataset.action,
    button.dataset.scenario ? {scenario: button.dataset.scenario} : {}));
}
function markSection() {
  const hash = window.location.hash || "#overview";
  for (const link of document.querySelectorAll(".nav-item")) {
    if (link.getAttribute("href") === hash) link.setAttribute("aria-current", "location");
    else link.removeAttribute("aria-current");
  }
}
window.addEventListener("hashchange", markSection);
markSection();
readSession().catch(error => notice(error.message, true));
