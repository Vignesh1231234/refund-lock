import { AppError, applyCommand, initialState, publicState } from "./engine.mjs";

const cookieName = "refund_lock_session";

function sessionId(request) {
  const value = request.headers.get("Cookie")?.match(/(?:^|;\s*)refund_lock_session=([\da-f-]{36})(?:;|$)/)?.[1];
  return value ?? crypto.randomUUID();
}

function response(body, status, cookie) {
  const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
  if (cookie) headers["Set-Cookie"] = cookie;
  return Response.json(body, { status, headers });
}

export function createApi(store) {
  return async function handle(request) {
    const url = new URL(request.url);
    if (url.pathname === "/api/health" && request.method === "GET") return response({ status: "ok" }, 200);
    if (url.pathname !== "/api/session") return response({ error: "Not found." }, 404);
    if (!["GET", "POST"].includes(request.method)) return response({ error: "Method not allowed." }, 405);
    const id = sessionId(request);
    const cookie = cookieName + "=" + id + "; Path=/; HttpOnly; SameSite=Strict; Max-Age=86400" +
      (url.protocol === "https:" ? "; Secure" : "");
    try {
      const now = Date.now();
      if (request.method === "GET") {
        const state = await store.read(id) ?? await store.create(id, initialState(now), now);
        return response(publicState(state), 200, cookie);
      }
      const origin = request.headers.get("Origin");
      if (origin && origin !== url.origin) throw new AppError(403, "Use the sandbox from its own origin.");
      if (request.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
        throw new AppError(415, "The request must use JSON.");
      }
      const reader = request.body?.getReader();
      if (!reader) throw new AppError(400, "Missing request body.");
      const decoder = new TextDecoder();
      let text = "", bytes = 0;
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        bytes += value.byteLength;
        if (bytes > 2048) {
          await reader.cancel();
          throw new AppError(413, "The request is too large.");
        }
        text += decoder.decode(value, { stream: true });
      }
      text += decoder.decode();
      let command;
      try { command = JSON.parse(text); }
      catch { throw new AppError(400, "Invalid JSON."); }
      const current = await store.read(id);
      if (!current) throw new AppError(409, "Open or refresh the sandbox before running a scenario.");
      const next = applyCommand(current, command, now);
      if (next !== current && !await store.update(id, current.revision, next, now)) {
        throw new AppError(409, "The sandbox changed. Review the latest account state.");
      }
      return response(publicState(next), 200, cookie);
    } catch (error) {
      if (error instanceof AppError) return response({ error: error.message }, error.status, cookie);
      console.error("Refund Lock storage or API error", error.message);
      return response({ error: "The sandbox service is unavailable." }, 500);
    }
  };
}

export function d1Store(db) {
  const read = async id => {
    const row = await db.prepare("SELECT state FROM sessions WHERE id = ?").bind(id).first();
    return row ? JSON.parse(row.state) : null;
  };
  return {
    read,
    async create(id, state, now) {
      const result = await db.prepare("INSERT OR IGNORE INTO sessions (id, revision, state, updated_at) VALUES (?, ?, ?, ?)")
        .bind(id, state.revision, JSON.stringify(state), now).run();
      return result.meta.changes ? state : read(id);
    },
    async update(id, revision, state, now) {
      const result = await db.prepare("UPDATE sessions SET revision = ?, state = ?, updated_at = ? WHERE id = ? AND revision = ?")
        .bind(state.revision, JSON.stringify(state), now, id, revision).run();
      return result.meta.changes === 1;
    },
  };
}
