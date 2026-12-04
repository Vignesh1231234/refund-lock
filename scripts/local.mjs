import { createServer } from "node:http";
import { Readable } from "node:stream";
import { DatabaseSync } from "node:sqlite";
import { mkdir, readFile } from "node:fs/promises";
import { createApi, d1Store } from "../src/api.mjs";
import { assetFiles, serveAsset } from "../src/web.mjs";

const root = new URL("../", import.meta.url);
await mkdir(new URL(".local/", root), {recursive: true});
const db = new DatabaseSync(new URL(".local/refund-lock.sqlite", root));
db.exec(await readFile(new URL("drizzle/0000_sessions.sql", root), "utf8"));
const adapter = {
  prepare(sql) {
    const statement = db.prepare(sql);
    return {
      bind(...args) {
        return {
          first: async () => statement.get(...args),
          run: async () => ({meta: statement.run(...args)}),
        };
      },
    };
  },
};
const api = createApi(d1Store(adapter));
const assets = {};
for (const [route, [file, type]] of Object.entries(assetFiles)) {
  assets[route] = { type, body: await readFile(new URL("public/" + file, root), "utf8") };
}

const server = createServer(async (incoming, outgoing) => {
  try {
    const options = {method: incoming.method, headers: incoming.headers};
    if (!["GET", "HEAD"].includes(incoming.method)) {
      options.body = Readable.toWeb(incoming);
      options.duplex = "half";
    }
    const url = new URL(incoming.url, "http://" + incoming.headers.host);
    const request = new Request(url, options);
    const response = url.pathname.startsWith("/api/") ? await api(request) : serveAsset(request, assets);
    outgoing.writeHead(response.status, Object.fromEntries(response.headers));
    if (response.body) Readable.fromWeb(response.body).pipe(outgoing);
    else outgoing.end();
  } catch (error) {
    console.error(error.message);
    outgoing.writeHead(500).end("Local sandbox unavailable");
  }
});
const port = Number(process.env.PORT ?? 8793);
server.listen(port, "127.0.0.1", () => {
  console.log("Refund Lock: http://127.0.0.1:" + server.address().port + "/");
});
