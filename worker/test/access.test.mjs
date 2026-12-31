import test from "node:test"; import assert from "node:assert"; import { createHmac } from "node:crypto";
import w from "../src/index.js";
const kv = new Map(); const env = { STATE: { get: async k => kv.get(k) ?? null, put: async (k, v) => void kv.set(k, v) }, GRAPH: "https://g", IG_TOKEN: "t", VERIFY_TOKEN: "v", IG_APP_SECRET: "s" };
const sent = []; globalThis.fetch = async (u, o) => { sent.push(JSON.parse(o.body)); return Response.json({}); };
const post = async (b, secret = "s") => { const raw = JSON.stringify(b); const p = []; const r = await w.fetch(new Request("https://x/webhook", { method: "POST", body: raw, headers: { "x-hub-signature-256": "sha256=" + createHmac("sha256", secret).update(raw).digest("hex") } }), env, { waitUntil: x => p.push(x) }); await Promise.all(p); return r.status; };
test("verify token", async () => {
  const g = t => w.fetch(new Request(`https://x/webhook?hub.mode=subscribe&hub.verify_token=${t}&hub.challenge=42`), env, {});
  assert.equal(await (await g("v")).text(), "42"); assert.equal((await g("no")).status, 403);
  assert.equal((await w.fetch(new Request("https://x/webhook?hub.mode=subscribe&hub.verify_token=undefined"), { ...env, VERIFY_TOKEN: undefined }, {})).status, 403);
});
test("signature is enforced", async () => { assert.equal(await post({ entry: [] }, "wrong"), 401); assert.equal(sent.length, 0); });
test("replies only to TEST123, never to itself", async () => {
  await post({ entry: [{ id: "me", changes: [{ field: "comments", value: { id: "c1", text: "TEST123", from: { id: "a" } } }, { field: "comments", value: { id: "c2", text: "nice", from: { id: "a" } } }], messaging: [{ sender: { id: "a" }, message: { text: "test123 " } }, { sender: { id: "me" }, message: { text: "test123", is_echo: true } }] }] });
  assert.deepEqual(sent.map(s => s.recipient), [{ comment_id: "c1" }, { id: "a" }]);
  const d = kv.get("diag"); assert.match(d, /"comments_received":2/); assert.doesNotMatch(d, /c1|nice/);
});
