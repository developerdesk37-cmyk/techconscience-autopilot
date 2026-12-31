// Stage 1: access test only. It checks whether Meta delivers public comments and DMs to this app
// and whether replies go out. It answers ONLY messages/comments that say TEST123. It never posts.
// Stored data: counters and error codes only. No names, IDs or message text.
const enc = new TextEncoder();
const TRIGGER = "test123";
const REPLY = "Test OK. This is the automated assistant of Techconscience. A real person from the team handles real enquiries.";

const page = (title, body) => new Response(
  `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><body style="font:17px/1.6 system-ui;max-width:680px;margin:40px auto;padding:0 20px"><h1>${title}</h1>${body}</body></html>`,
  { headers: { "content-type": "text/html; charset=utf-8" } });

const PRIVACY = `<p>This page covers the automated assistant on the Techconscience Instagram account @techconscience.mvp.</p>
<h2>What we receive</h2><p>When you comment on our posts or message us, Instagram sends us your Instagram ID, username and the text you wrote. If you choose to share your name, phone number or business need, we keep that too.</p>
<h2>Why</h2><p>To answer you, send the guide you asked for, and let our team contact you.</p>
<h2>Who sees it</h2><p>Our team, and the service providers that run the assistant (Meta, Cloudflare and AI text providers). We do not sell your data.</p>
<h2>Your choices</h2><p>Type STOP to end follow-up messages. To have your data deleted, see <a href="/data-deletion">data deletion</a> or email hello@techconscience.com.</p>`;
const DELETION = `<p>To delete the data we hold about you, send DELETE MY DATA to @techconscience.mvp on Instagram, or email hello@techconscience.com from any address with your Instagram username.</p><p>Our team removes your messages, contact details and enquiry record, then confirms to you.</p>`;

export async function validSignature(secret, raw, header) {
  const m = /^sha256=([0-9a-f]{64})$/.exec(header || "");
  if (!secret || !m) return false;
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  const sig = Uint8Array.from(m[1].match(/../g), h => parseInt(h, 16));
  return crypto.subtle.verify("HMAC", key, sig, raw);
}

export function parseEvents(body) {
  const out = [];
  for (const e of body.entry || []) {
    for (const c of e.changes || [])
      if (c.field === "comments" && c.value?.id && c.value.from?.id !== e.id) out.push({ kind: "comment", text: c.value.text || "", to: { comment_id: c.value.id } });
    for (const m of e.messaging || [])
      if (m.message && !m.message.is_echo && m.sender?.id && m.sender.id !== e.id) out.push({ kind: "message", text: m.message.text || "", to: { id: m.sender.id } });
  }
  return out;
}
export const isTest = t => t.trim().toLowerCase() === TRIGGER;

async function handle(env, body) {
  const events = parseEvents(body);
  if (!events.length) return;
  const d = JSON.parse(await env.STATE.get("diag") || "{}");
  for (const ev of events) {
    d[`${ev.kind}s_received`] = (d[`${ev.kind}s_received`] || 0) + 1;
    if (!isTest(ev.text)) continue;
    let result = "ok";
    try {
      const r = await fetch(`${env.GRAPH}/me/messages`, {
        method: "POST",
        headers: { authorization: `Bearer ${env.IG_TOKEN}`, "content-type": "application/json" },
        body: JSON.stringify({ recipient: ev.to, message: { text: REPLY } }),
      });
      if (!r.ok) { const x = (await r.json().catch(() => ({}))).error || {}; result = `error ${r.status} code ${x.code ?? "?"} sub ${x.error_subcode ?? "-"}`; }
    } catch { result = "network error"; }
    d[`${ev.kind}_reply`] = result;
  }
  d.updated = new Date().toISOString();
  await env.STATE.put("diag", JSON.stringify(d));
}

export default {
  async fetch(req, env, ctx) {
    const u = new URL(req.url);
    if (u.pathname === "/privacy") return page("Privacy policy", PRIVACY);
    if (u.pathname === "/data-deletion") return page("Data deletion", DELETION);
    if (u.pathname === "/status") return Response.json({ stage: "access-test", posting: "off", ...JSON.parse(await env.STATE.get("diag") || "{}") });
    if (u.pathname === "/webhook" && req.method === "GET") {
      const ok = env.VERIFY_TOKEN && u.searchParams.get("hub.mode") === "subscribe" && u.searchParams.get("hub.verify_token") === env.VERIFY_TOKEN;
      return ok ? new Response(u.searchParams.get("hub.challenge") || "") : new Response("forbidden", { status: 403 });
    }
    if (u.pathname === "/webhook" && req.method === "POST") {
      const raw = await req.arrayBuffer();
      if (!await validSignature(env.IG_APP_SECRET, raw, req.headers.get("x-hub-signature-256"))) return new Response("bad signature", { status: 401 });
      let body; try { body = JSON.parse(new TextDecoder().decode(raw)); } catch { return new Response("bad json", { status: 400 }); }
      ctx.waitUntil(handle(env, body));
      return new Response("ok");
    }
    return new Response("not found", { status: 404 });
  },
};
