/**
 * VECTORA — Worker d'hébergement
 * Sert l'application statique (public/) et expose une API légère.
 * Architecture prête pour une synchronisation cloud (D1) dans une version ultérieure.
 */

const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "SAMEORIGIN",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "geolocation=(), microphone=(), camera=()",
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname.startsWith("/api/")) {
      return handleApi(request, url, env);
    }

    // Assets statiques
    let res = await env.ASSETS.fetch(request);

    // Repli SPA : toute route inconnue renvoie l'application
    if (res.status === 404 && request.method === "GET") {
      const index = new URL("/index.html", url.origin);
      res = await env.ASSETS.fetch(new Request(index, request));
    }

    const headers = new Headers(res.headers);
    for (const [k, v] of Object.entries(SECURITY_HEADERS)) headers.set(k, v);
    if (url.pathname === "/" || url.pathname.endsWith(".html")) {
      headers.set("Cache-Control", "no-cache");
    }
    return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
  },
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}

async function handleApi(request, url, env) {
  if (url.pathname === "/api/health") {
    return json({
      ok: true,
      app: "VECTORA",
      version: "2.2.2",
      runtime: "cloudflare-workers",
      storage: "local",
      time: new Date().toISOString(),
    });
  }
  return json({ ok: false, error: "not_found" }, 404);
}
