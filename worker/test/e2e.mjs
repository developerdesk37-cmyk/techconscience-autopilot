// Full run against a fake Instagram on this machine. Needs: node test/e2e.mjs
import http from "node:http"; import { spawn, execFileSync } from "node:child_process"; import { createHmac } from "node:crypto"; import assert from "node:assert"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
const calls = []; let mode = process.env.MODE || "ok";
const srv = http.createServer((q, r) => { let b = ""; q.on("data", d => b += d).on("end", () => { const u = new URL(q.url, "http://x"), p = u.pathname.replace("/v", ""); const body = b ? JSON.parse(b) : null; calls.push({ m: q.method, p: u.pathname, body });
  const send = (o, s = 200) => { r.writeHead(s, { "content-type": "application/json" }); r.end(JSON.stringify(o)); };
  if (u.pathname.endsWith("/me/assigned_instagram_accounts")) return send({ data: [{ id: "999", username: "another.client" }, { id: "111", username: "techconscience.ai" }] });
  if (u.pathname.endsWith("/subscribed_apps")) return send({ success: true });
  if (u.pathname.endsWith("/debug_token")) return send({ data: { is_valid: true, expires_at: 0 } });
  if (u.pathname.endsWith("/messages")) return send({ recipient_id: body.recipient.id || "u-" + body.recipient.comment_id, message_id: "x" });
  if (u.pathname.endsWith("/media")) { if (mode === "block") return send({ error: { code: 4, message: "Application request limit reached" } }, 403); if (body.trial_params) return send({ error: { code: 100, message: "not eligible" } }, 400); return send({ id: "cont" + calls.length }); }
  if (u.pathname.endsWith("/media_publish")) return send({ id: "media" + calls.length });
  if (/cont\d+$/.test(u.pathname)) return send({ status_code: "FINISHED" });
  const id = u.pathname.split("/").pop(); send({ username: id === "own" ? "shaazamaan.shaji" : "user_" + id, id }); }); });
await new Promise(r => srv.listen(8799, r));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "e2e-")), root = new URL("..", import.meta.url).pathname;
const nextTue = () => { const d = new Date(); d.setUTCDate(d.getUTCDate() + ((2 - d.getUTCDay() + 7) % 7 || 7)); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 15, 12) - Date.now(); }; const clock = nextTue();
let w; const base = "http://127.0.0.1:8798", sleep = ms => new Promise(r => setTimeout(r, ms));
const start = async v => { const cfg = root + "wrangler.e2e.toml"; fs.writeFileSync(cfg, fs.readFileSync(root + "wrangler.toml", "utf8").replace(/\[ai\]\nbinding = "AI"\n/, "").replace("__KV_ID__", "local").replace(/HOLD_POSTING = "1"/, `HOLD_POSTING = "${v.hold}"`).replace(/BOT_PUBLIC = "0"/, `BOT_PUBLIC = "${v.pub}"`).replace(/GRAPH = .*/, 'GRAPH = "http://127.0.0.1:8799/v"'));
  if (v.seed) for (const i of [1, 2, 3]) execFileSync("npx", ["wrangler", "kv", "key", "put", `media:r00${i}`, "fakevideo", "--metadata", JSON.stringify({ caption: "cap " + i, page: 1 }), "--binding", "STATE", "--local", "--persist-to", dir, "-c", cfg], { cwd: root, stdio: "ignore" });
  if (v.seed) execFileSync("npx", ["wrangler", "kv", "key", "put", "report", JSON.stringify({ at: 1, problems: ["The job 'factory' failed on GitHub."], week: { text: "ok" } }), "--binding", "STATE", "--local", "--persist-to", dir, "-c", cfg], { cwd: root, stdio: "ignore" });
  w = spawn("npx", ["wrangler", "dev", "-c", cfg, "--port", "8798", "--persist-to", dir, "--test-scheduled", ...Object.entries({ IG_TOKEN: "tok123456789012", IG_APP_SECRET: "sec", VERIFY_TOKEN: "ver", DASH_KEY: "k".repeat(32), TEST_CLOCK: String(clock) }).flatMap(([a, b]) => ["--var", `${a}:${b}`])], { cwd: root, detached: true, stdio: ["ignore", "pipe", "pipe"] });
  let log = ""; w.stdout.on("data", d => log += d); w.stderr.on("data", d => log += d); w.log = () => log; for (let i = 0; i < 90; i++) { try { if ((await fetch(base + "/status")).ok) return; } catch { } await sleep(500); } throw new Error("no start\n" + log); };
const stop = async () => { try { process.kill(-w.pid); } catch { } await sleep(1500); };
let n = 0; const hook = async (b, sec = "sec") => { const raw = JSON.stringify({ entry: [{ id: "111", ...b }] }); const r = await fetch(base + "/webhook", { method: "POST", body: raw, headers: { "x-hub-signature-256": "sha256=" + createHmac("sha256", sec).update(raw).digest("hex") } }); await sleep(500); return r.status; };
const msg = (from, text, mid = "m" + ++n) => hook({ messaging: [{ sender: { id: from }, message: { mid, text } }] }), com = (from, text, media = "md1", id = "c" + ++n) => hook({ changes: [{ field: "comments", value: { id, text, from: { id: from, username: from === "own" ? "shaazamaan.shaji" : "user_" + from }, media: { id: media } } }] });
const dms = () => calls.filter(c => c.p.endsWith("/messages")).map(c => c.body.message.text), api = async (p, b, k = "k".repeat(32)) => { const r = await fetch(base + "/api/" + p, { method: b ? "POST" : "GET", headers: { "x-key": k }, body: b && JSON.stringify(b) }); return { s: r.status, j: await r.json() }; };
const tick = async () => { await fetch(base + "/__scheduled?cron=*+*+*+*+*"); await sleep(900); };
async function main() {
  await start({ hold: 1, pub: 0, seed: 1 });
  assert.equal(await msg("a", "TEST123", "bad") && await hook({}, "wrong"), 401);
  assert.equal(dms().length, 1); await msg("a", "hello"); await com("a", "STOCK"); assert.equal(dms().length, 1, "strangers get nothing before go-live");
  await msg("own", "hello"); assert.equal(dms().length, 2); await tick(); assert.ok(!calls.some(c => c.p.endsWith("/media")), "hold means no posting");
  assert.ok(calls.some(c => c.p.endsWith("/111/subscribed_apps") && c.body.subscribed_fields === "messages,comments"), "page subscribed"); assert.ok(calls.some(c => c.p.endsWith("/111/messages")), "sent from our page"); assert.ok(!calls.some(c => c.p.includes("/999")), "other clients never touched");
  await stop(); calls.length = 0; await start({ hold: 0, pub: 1 });
  await com("b", "Stock please"); assert.match(dms()[0], /Stock check[\s\S]*Type STOP/); await com("b", "stock"); assert.equal(dms().length, 1); await com("own", "STOCK"); await com("own", "STOCK"); assert.equal(dms().length, 3, "owner can repeat");
  for (const t of ["We miss phone orders in our bakery", "about 1500", "+44 20 7946 0958"]) await msg("d", t);
  await msg("d", "+44 20 7946 0958", "m" + n); const D = dms().slice(3); assert.equal(D.length, 3, "duplicate delivery ignored"); assert.match(D[0], /automated assistant[\s\S]*STOP/); assert.doesNotMatch(D[1], /automated assistant/);
  let d = (await api("data")).j; assert.equal(d.leads.length, 1); assert.equal(d.leads[0].need, "We miss phone orders in our bakery"); assert.equal(d.leads[0].phone, "+442079460958"); assert.equal(d.leads[0].budget, "about 1500");
  await msg("e", "I called, nobody picked up"); d = (await api("data")).j; assert.match(d.leads.find(l => l.name === "user_e").urgent, /no answer/);
  await msg("f", "looking for a job"); assert.equal((await api("data")).j.leads.length, 2); await msg("d", "delete my data"); assert.equal((await api("data")).j.leads.length, 1);
  assert.equal((await api("data", null, "wrong")).s, 403); await api("lead", { id: "e", status: "won", notes: "ok" }); assert.equal((await api("data")).j.leads[0].status, "won");
  assert.equal((await api("subscribe", { endpoint: "https://evil.example/x" })).s, 400); assert.equal((await api("pushkey", {})).j.key.length, 87);
  const nk = (await api("rotate", {})).j.key; assert.equal((await api("data")).s, 403); assert.equal((await api("data", null, nk)).s, 200);
  assert.equal((await api("data", null, nk)).j.report.problems[0], "The job 'factory' failed on GitHub."); assert.ok((await api("data", null, nk)).j.alerts.some(a => /factory/.test(a.text)), "GitHub problems become alerts");
  const r = await fetch(base + "/media/r001.mp4", { headers: { range: "bytes=0-3" } }); assert.equal(r.status, 206); assert.equal(await r.text(), "fake");
  await tick(); await tick(); await tick(); await tick();
  const up = calls.filter(c => c.p.endsWith("/111/media")), pub = calls.filter(c => c.p.endsWith("media_publish"));
  if (mode === "block") { assert.equal(pub.length, 0); const d2 = (await api("data", null, nk)).j; assert.ok(d2.pages[0].hold > Date.now() + 13 * 864e5); assert.ok(d2.alerts.some(a => /Safety brake/.test(a.text))); console.log("BRAKE OK"); return void 0; }
  assert.equal(pub.length, 1, "exactly one post per slot"); assert.ok(up.every(c => c.body.is_ai_generated === true), "AI label"); assert.equal(up[0].body.media_type, "REELS"); assert.match(up[0].body.video_url, /\/media\/r001\.mp4$/);
  console.log("E2E OK"); globalThis.shotKey = nk; if (process.env.SHOT) { fs.writeFileSync("/tmp/dash.key", nk); await sleep(+process.env.SHOT); }
}
try { await main(); } catch (e) { console.error(e.message, "\n", dms(), (w.log() || "").slice(-1500)); process.exitCode = 1; } finally { await stop(); srv.close(); fs.rmSync(root + "wrangler.e2e.toml", { force: true }); }
