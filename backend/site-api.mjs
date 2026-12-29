// Site backend routes handled by worker.mjs before static asset serving.

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });

async function readBody(request) {
  const ct = request.headers.get("content-type") || "";
  if (ct.includes("application/json")) {
    try { return await request.json(); } catch { return null; }
  }
  const text = await request.text();
  try { return JSON.parse(text); } catch {
    return Object.fromEntries(new URLSearchParams(text));
  }
}

export async function handleSiteApi(request, env) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/$/, "") || "/";

  if (path === "/api/_site/contact" || path === "/api/contact") {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: { allow: "POST, OPTIONS" } });
    }
    if (request.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
    const body = await readBody(request);
    if (!body || typeof body !== "object") return json({ ok: false, error: "invalid_body" }, 400);
    const email = String(body.email || "").trim().slice(0, 320);
    const name = String(body.name || "").trim().slice(0, 200);
    const message = String(body.message || "").trim().slice(0, 10000);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ ok: false, error: "invalid_email" }, 400);
    if (message.length < 2) return json({ ok: false, error: "invalid_message" }, 400);
    if (!env.DB) return json({ ok: false, error: "database_unavailable" }, 503);
    const bytes = new Uint8Array(8);
    crypto.getRandomValues(bytes);
    const id = "msg_" + Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    try {
      await env.DB.prepare(
        "INSERT INTO shipsite_contact_messages (id, path, payload, created_at) VALUES (?, ?, ?, ?)"
      ).bind(id, "/contact/", JSON.stringify({ name, email, message }), new Date().toISOString()).run();
      return json({ ok: true, id });
    } catch (err) {
      return json({ ok: false, error: "storage_failed" }, 500);
    }
  }

  if (path === "/api/_site/events") {
    if (request.method === "OPTIONS") return new Response(null, { status: 204 });
    if (request.method !== "POST") return json({ ok: false }, 405);
    const body = await readBody(request);
    if (body && env.DB) {
      try {
        const list = Array.isArray(body) ? body : [body];
        for (const ev of list.slice(0, 20)) {
          if (!ev || typeof ev.name !== "string") continue;
          const id = crypto.randomUUID();
          await env.DB.prepare(
            "INSERT INTO shipsite_events (id, name, path, props, occurred_at, sid) VALUES (?, ?, ?, ?, ?, ?)"
          ).bind(
            id,
            ev.name.slice(0, 80),
            String(ev.path || url.pathname).slice(0, 300),
            JSON.stringify(ev.props || {}).slice(0, 4000),
            new Date().toISOString(),
            String(ev.sid || "").slice(0, 64)
          ).run();
        }
      } catch {
        // Analytics never breaks the visitor's action.
      }
    }
    return json({ ok: true });
  }

  if (path.startsWith("/api/")) {
    if (path === "/api/pay/status") {
      return json({ keysBound: false, mode: "setup", plans: [], publicSalesAllowed: false, requiresBilling: false });
    }
    return json({ ok: false, error: "not_found" }, 404);
  }
  return null;
}

export function withSiteHeaders(response, url, env, isHtmlLike) {
  const headers = new Headers(response.headers);
  const isLocal = url.hostname === "localhost" || url.hostname === "127.0.0.1" || /^\d+\.\d+\.\d+\.\d+$/.test(url.hostname);
  const siteUrl = env.NEXT_PUBLIC_SITE_URL || "";
  const isProdHost = siteUrl && url.hostname === new URL(siteUrl).hostname;
  if (!isProdHost && !isLocal) {
    headers.set("X-Robots-Tag", "noindex, nofollow");
  }
  if (url.protocol === "https:") {
    headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  if (isProdHost) headers.set("X-Frame-Options", "DENY");
  if (env.CF_VERSION_METADATA && env.CF_VERSION_METADATA.id) {
    headers.set("X-Shipsite-Worker-Version", env.CF_VERSION_METADATA.id);
  }
  const pathname = url.pathname;
  if (pathname.startsWith("/_next/static/")) {
    headers.set("Cache-Control", "public, max-age=31536000, immutable");
  } else if (isHtmlLike || headers.get("content-type")?.includes("text/html")) {
    headers.set("Cache-Control", "no-cache");
  }
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}
