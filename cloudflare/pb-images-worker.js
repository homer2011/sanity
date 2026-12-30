// Cloudflare Worker that shows the PB pictures from the R2 bucket.
// Paste this in the Worker editor on Cloudflare. The Worker needs an R2 binding with the name IMAGES.
// It can only show pictures: nobody can upload, delete or list files through it.

const TYPES = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp" };

const text = (message, status, headers = {}) => new Response(message, { status, headers: { "content-type": "text/plain; charset=utf-8", ...headers } });

export default {
  async fetch(request, env) {
    if (request.method !== "GET" && request.method !== "HEAD") return text("Only GET is allowed", 405, { allow: "GET, HEAD" });

    // File names have spaces and colons in them, so %20 has to become a space again
    let name;
    try { name = decodeURIComponent(new URL(request.url).pathname.slice(1)); } catch { return text("Not found", 404); }

    const type = TYPES[name.split(".").pop().toLowerCase()];
    if (!name.includes(".") || !type) return text("Not found", 404);

    const file = request.method === "HEAD" ? await env.IMAGES.head(name) : await env.IMAGES.get(name, { onlyIf: request.headers });
    if (!file) return text("Not found", 404);

    const headers = {
      "content-type": type,
      "etag": file.httpEtag,
      "cache-control": "public, max-age=31536000, immutable", // a PB picture never changes, so browsers keep it for a year
      "x-content-type-options": "nosniff",
    };
    if (request.method === "HEAD") return new Response(null, { headers: { ...headers, "content-length": String(file.size) } });
    if (!file.body) return new Response(null, { status: 304, headers }); // the browser already has this picture
    return new Response(file.body, { headers });
  },
};
