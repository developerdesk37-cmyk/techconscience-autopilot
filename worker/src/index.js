// Techconscience autopilot: public entry point. Private state is in brain.js, rules in logic.js, dashboard in dash.js.
import { DASH, SW } from "./dash.js";
export { Brain } from "./brain.js";
const enc = new TextEncoder();
const page = (title, body) => new Response(
  `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><body style="font:17px/1.6 system-ui;max-width:680px;margin:40px auto;padding:0 20px"><h1>${title}</h1>${body}</body></html>`,
  { headers: { "content-type": "text/html; charset=utf-8" } });

const PRIVACY = `<p>This page covers the automated assistant on the Techconscience Instagram account @techconscience.mvp.</p>
<h2>What we receive</h2><p>When you comment on our posts or message us, Instagram sends us your Instagram ID, username and the text you wrote. If you choose to share your name, phone number or business need, we keep that too.</p>
<h2>Why</h2><p>To answer you, send the guide you asked for, and let our team contact you.</p>
<h2>Who sees it</h2><p>Our team, and the service providers that run the assistant (Meta, Cloudflare and AI text providers). We do not sell your data.</p>
<h2>Your choices</h2><p>Type STOP to end follow-up messages. To have your data deleted, see <a href="/data-deletion">data deletion</a> or email hello@techconscience.com.</p>`;
const DELETION = `<p>To delete the data we hold about you, send DELETE MY DATA to @techconscience.mvp on Instagram, or email hello@techconscience.com with your Instagram username.</p><p>The assistant deletes your messages, contact details and enquiry record straight away and confirms to you. Private backups that still contain them expire within 30 days.</p>`;


export async function validSignature(secret, raw, header) {
  const m = /^sha256=([0-9a-f]{64})$/.exec(header || "");
  if (!secret || !m) return false;
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  const sig = Uint8Array.from(m[1].match(/../g), h => parseInt(h, 16));
  return crypto.subtle.verify("HMAC", key, sig, raw);
}


const brain = env => env.BRAIN.get(env.BRAIN.idFromName("main"));
export default {
  async scheduled(_e, env, ctx) { ctx.waitUntil(brain(env).tick()); },
  async fetch(req, env, ctx) {
    const u = new URL(req.url), p = u.pathname;
    if (p === "/privacy") return page("Privacy policy", PRIVACY);
    if (p === "/data-deletion") return page("Data deletion", DELETION);
    if (p === "/status") return brain(env).fetch(req);
    if (p === "/webhook" && req.method === "GET") {
      const ok = env.VERIFY_TOKEN && u.searchParams.get("hub.mode") === "subscribe" && u.searchParams.get("hub.verify_token") === env.VERIFY_TOKEN;
      return ok ? new Response(u.searchParams.get("hub.challenge") || "") : new Response("forbidden", { status: 403 });
    }
    if (p === "/webhook" && req.method === "POST") {
      const raw = await req.arrayBuffer();
      if (!await validSignature(env.IG_APP_SECRET, raw, req.headers.get("x-hub-signature-256"))) return new Response("bad signature", { status: 401 });
      ctx.waitUntil(brain(env).fetch("https://brain/webhook", { method: "POST", body: raw }));
      return new Response("ok");
    }
    const m = /^\/media\/([a-z0-9]+)\.mp4$/.exec(p);
    if (m) return media(req, env, m[1]);
    // The secret is after the # in the dashboard link, so it never reaches server logs.
    if (p === "/app") return new Response(DASH, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "referrer-policy": "no-referrer", "x-robots-tag": "noindex", "content-security-policy": "default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'" } });
    if (p === "/sw.js") return new Response(SW, { headers: { "content-type": "text/javascript", "cache-control": "no-cache" } });
    if (p === "/app.webmanifest") return Response.json({ name: "Techconscience leads", short_name: "Leads", start_url: "/app", display: "standalone", background_color: "#0a1428", theme_color: "#0a1428", icons: [{ src: "/icon.png", sizes: "512x512", type: "image/png" }] }, { headers: { "content-type": "application/manifest+json" } });
    if (p === "/icon.png") { const b = await env.STATE.get("icon", "arrayBuffer"); return b ? new Response(b, { headers: { "content-type": "image/png", "cache-control": "public, max-age=86400" } }) : new Response("", { status: 404 }); }
    if (p.startsWith("/api/")) return brain(env).fetch(req);
    return new Response("not found", { status: 404 });
  },
};
async function media(req, env, id) {
  const b = await env.STATE.get("media:" + id, "arrayBuffer"); if (!b) return new Response("not found", { status: 404 });
  const h = { "content-type": "video/mp4", "accept-ranges": "bytes" }, r = /^bytes=(\d+)-(\d*)$/.exec(req.headers.get("range") || "");
  if (!r) return new Response(b, { headers: { ...h, "content-length": String(b.byteLength) } });
  const s = +r[1], e = Math.min(r[2] ? +r[2] : b.byteLength - 1, b.byteLength - 1);
  if (s > e) return new Response("", { status: 416, headers: { "content-range": `bytes */${b.byteLength}` } });
  return new Response(b.slice(s, e + 1), { status: 206, headers: { ...h, "content-range": `bytes ${s}-${e}/${b.byteLength}`, "content-length": String(e - s + 1) } });
}
