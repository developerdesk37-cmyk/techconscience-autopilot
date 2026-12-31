import test from "node:test"; import assert from "node:assert"; import fs from "node:fs"; import * as L from "../src/logic.js";
const T = JSON.parse(fs.readFileSync(new URL("../../content/topics.json", import.meta.url))), K = Object.keys(T);
test("every keyword reaches its own guide; near misses don't", () => {
  for (const k of K) for (const t of [k, k.toLowerCase(), ` ${k}! `, `${k} please`]) assert.equal(L.matchKeyword(t, K), k);
  assert.equal(L.matchKeyword("follow up", K), "FOLLOWUP"); assert.equal(L.matchKeyword("complant", K), "COMPLAINT");
  for (const t of ["nice video", "great", "this is a very long story about my stock and staff", "🔥"]) assert.equal(L.matchKeyword(t, K), null);
});
test("guides fit in one DM and never name the solution", () => { for (const k of K) { const g = T[k].guide.join("\n"); assert.ok(Buffer.byteLength(g) < 720, k); assert.doesNotMatch(g, /white.?label|\bMVP\b|\bour (app|tool|software)/i); } });
test("slow start: 1, 2, 3 a week then 1..5 a day, never more than 5", () => {
  const start = Date.UTC(2027, 0, 5, 15), count = (st, days) => { let n = 0; for (let i = 0; i < days; i++) n += L.slotsOn(Date.UTC(2027, 1, 1 + i), st).length; return n; };
  assert.deepEqual([0, 1, 2].map(s => count(s, 7)), [1, 2, 3]); assert.deepEqual([3, 4, 5, 6, 7].map(s => count(s, 1)), [1, 2, 3, 4, 5]);
  assert.equal(L.stageIndex(start, start + 900 * L.DAY), 7); assert.equal(L.stageIndex(start, start + 100 * L.DAY, 1), 2); assert.equal(L.stageIndex(start, start), 0);
});
test("each slot fires once, in local time with daylight saving", () => {
  assert.equal(L.zoned("America/New_York", 2027, 0, 5, 12, 0), Date.UTC(2027, 0, 5, 17)); assert.equal(L.zoned("America/New_York", 2027, 6, 5, 12, 0), Date.UTC(2027, 6, 5, 16));
  const seen = new Set(); for (let t = Date.UTC(2027, 7, 2, 12); t < Date.UTC(2027, 7, 9, 12); t += 3e5) { const s = L.dueSlot(t, 7); if (s) seen.add(s); } assert.equal(seen.size, 35);
});
test("message kinds", () => {
  const c = { "STOP": "stop", "stop messages": "stop", "START": "start", "Are you a bot?": "bot", "I called, nobody picked up": "nopickup", "I sent an email, no reply": "nopickup", "is this number on whatsapp?": "whatsapp", "call me at 5": "callme", "what's your number": "contact", "how much?": "price", "where are you located?": "location", "I want a refund": "complaint", "your number is not working": "wrongnumber", "hi": "hi", "I'm looking for a job": "other", "delete my data": "delete", "we stop losing customers when we call": "text", "I run a clinic and we miss bookings": "text", "thanks": "thanks" };
  for (const [t, k] of Object.entries(c)) assert.equal(L.kindOf(t), k, t);
});
test("phone numbers", () => { assert.equal(L.findPhone("my no is +971 50 123 4567"), "+971501234567"); assert.equal(L.findPhone("+91 7907739375"), null); assert.equal(L.findPhone("budget 5000"), null); });
test("full chat becomes one lead", () => {
  let p = {}; const say = t => { const r = L.reply(p, t); Object.assign(p, r.patch); return r; };
  say("hi"); say("We lose track of deliveries"); assert.equal(p.need, "We lose track of deliveries"); assert.equal(p.stage, "budget");
  say("around 2000 dollars"); assert.equal(p.budget, "around 2000 dollars"); assert.equal(p.stage, "phone");
  const r = say("+1 212 555 0133"); assert.ok(r.lead); assert.equal(p.phone, "+12125550133"); assert.equal(p.stage, "done"); assert.doesNotMatch(r.text, /\?/);
});
test("no reply invents a price or an address", () => { for (const t of ["how much?", "where is your office?"]) assert.doesNotMatch(L.reply({}, t).text, /[$€£]|USD|AED|Kerala|Trivandrum/); });
