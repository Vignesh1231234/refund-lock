export function serveAsset(request, assets) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method not allowed", {status: 405});
  }
  const path = new URL(request.url).pathname;
  const asset = assets[path];
  if (!asset) return new Response("Not found", {status: 404});
  const headers = {
    "Content-Type": asset.type,
    "Cache-Control": "no-cache",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "same-origin",
    "Content-Security-Policy": "default-src 'self'; base-uri 'none'; object-src 'none'; form-action 'self'",
  };
  return new Response(request.method === "HEAD" ? null : asset.body, {headers});
}

export const assetFiles = {
  "/": ["index.html", "text/html; charset=utf-8"],
  "/styles.css": ["styles.css", "text/css; charset=utf-8"],
  "/app.js": ["app.js", "text/javascript; charset=utf-8"],
};
