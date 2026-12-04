import { cp, mkdir, readFile, writeFile } from "node:fs/promises";
import { assetFiles } from "../src/web.mjs";

const root = new URL("../", import.meta.url);
const output = new URL("dist/server/", root);
await mkdir(output, {recursive: true});
for (const file of ["engine.mjs", "api.mjs", "web.mjs"]) {
  await cp(new URL("src/" + file, root), new URL(file, output));
}
const assets = {};
for (const [route, [file, type]] of Object.entries(assetFiles)) {
  assets[route] = { type, body: await readFile(new URL("public/" + file, root), "utf8") };
}
await writeFile(new URL("assets.mjs", output), "export default " + JSON.stringify(assets) + ";\n");
await writeFile(new URL("index.js", output), `
import { createApi, d1Store } from "./api.mjs";
import { serveAsset } from "./web.mjs";
import assets from "./assets.mjs";
export default {
  fetch(request, env) {
    const url = new URL(request.url);
    return url.pathname.startsWith("/api/") ? createApi(d1Store(env.DB))(request) : serveAsset(request, assets);
  },
};
`);
console.log("Built Cloudflare Worker at dist/server/index.js");
