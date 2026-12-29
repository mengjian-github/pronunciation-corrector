// Site backend routes handled by worker.mjs before static asset serving.
import { fulfillStripeEvent } from "./fulfillment.mjs";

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
    // --- Platform session fallbacks (used when the auth bridge is unbound;
    // the module's shipsite_sessions table stays authoritative if bound) ---
    const wantsHtml = (request.headers.get("accept") || "").includes("text/html");
    const COOKIES = "shipsite_session, shipsite_session_hint; Path=/; Max-Age=0; HttpOnly; SameSite=Lax; Secure";

    if (path === "/api/auth/me" && request.method === "GET") {
      if (!env.DB) return json({ signedIn: false }, 401);
      const cookies = Object.fromEntries(
        (request.headers.get("cookie") || "").split(";").map((c) => {
          const i = c.indexOf("=");
          return i < 0 ? ["", ""] : [c.slice(0, i).trim(), c.slice(i + 1).trim()];
        }).filter(([k]) => k)
      );
      const token = cookies.shipsite_session || "";
      if (!token) return json({ signedIn: false }, 401);
      const tokenHash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token))))
        .map((b) => b.toString(16).padStart(2, "0")).join("");
      try {
        const rows = await env.DB.prepare(
          "SELECT user_sub, user_email FROM shipsite_sessions WHERE token_hash = ? AND expires_at > ?"
        ).bind(tokenHash, new Date().toISOString()).all();
        const row = rows.results?.[0];
        if (!row) return json({ signedIn: false }, 401);
        const email = String(row.user_email || "");
        return json({
          signedIn: true,
          user: { email, name: email.split("@")[0], picture: "" },
          plan: "free",
          subscription: false,
        });
      } catch {
        return json({ signedIn: false }, 401);
      }
    }

    if (path === "/api/auth/logout") {
      if (!["GET", "POST"].includes(request.method)) return json({ ok: false, error: "method_not_allowed" }, 405);
      if (env.DB) {
        const cookies = Object.fromEntries(
          (request.headers.get("cookie") || "").split(";").map((c) => {
            const i = c.indexOf("=");
            return i < 0 ? ["", ""] : [c.slice(0, i).trim(), c.slice(i + 1).trim()];
          }).filter(([k]) => k)
        );
        const token = cookies.shipsite_session || "";
        if (token) {
          const tokenHash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token))))
            .map((b) => b.toString(16).padStart(2, "0")).join("");
          try {
            await env.DB.prepare("DELETE FROM shipsite_sessions WHERE token_hash = ?").bind(tokenHash).run();
          } catch {
            // Logout never fails the request.
          }
        }
      }
      const clear = [
        "Set-Cookie: shipsite_session=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax; Secure",
        "Set-Cookie: shipsite_session_hint=; Path=/; Max-Age=0; SameSite=Lax; Secure",
      ];
      if (wantsHtml) {
        return new Response(null, { status: 303, headers: { Location: "/", "Set-Cookie": clear } });
      }
      return new Response(JSON.stringify({ ok: true, signedOut: true }), {
        status: 200,
        headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "Set-Cookie": clear },
      });
    }

    if (path === "/api/auth/config" && request.method === "GET") {
      // No direct Google client configured on this site; sign-in turns on
      // when the platform binds the bridge pair.
      return json({ available: false, reason: "signin_unavailable" }, 409);
    }

    if (path === "/api/auth/google/start" || path === "/api/auth/google/callback") {
      // Never fall back on a broker error and never open a direct OAuth
      // flow here: no session is created, the visitor is told sign-in is
      // unavailable on this site.
      if (wantsHtml) {
        return new Response(null, { status: 303, headers: { Location: "/?signin=unavailable" } });
      }
      return json({ ok: false, error: "signin_unavailable" }, 409);
    }

    // --- Payments ---
    if (path === "/api/pay/status") {
      return json({ keysBound: false, mode: "setup", plans: [], publicSalesAllowed: false, requiresBilling: false });
    }
    if (path === "/api/pay/plan") {
      // Sales are paused on this site: no plans, no checkout.
      return json({ ok: true, plans: [], publicSalesAllowed: false, requiresBilling: false });
    }
    if (path === "/api/pay/webhook" && request.method === "POST") {
      if (!env.DB) return json({ received: false, error: "database_unavailable" }, 503);
      const secret = env.STRIPE_WEBHOOK_SECRET || "";
      const sigHeader = request.headers.get("stripe-signature") || "";
      const parts = Object.fromEntries(
        sigHeader.split(",").map((p) => {
          const i = p.indexOf("=");
          return i < 0 ? ["", ""] : [p.slice(0, i).trim(), p.slice(i + 1).trim()];
        }).filter(([k]) => k)
      );
      const raw = await request.text();
      if (!secret || !parts.v1 || !parts.t) {
        return json({ received: false, error: "invalid_signature" }, 400);
      }
      const expected = Array.from(
        new Uint8Array(await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"])
          .then((key) => crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${parts.t}.${raw}`))))
      ).map((b) => b.toString(16).padStart(2, "0")).join("");
      if (parts.v1 !== expected) {
        return json({ received: false, error: "invalid_signature" }, 400);
      }
      let event;
      try { event = JSON.parse(raw); } catch { return json({ received: false, error: "invalid_payload" }, 400); }
      await fulfillStripeEvent(event, env);
      return json({ received: true });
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
