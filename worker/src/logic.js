// Pure rules (no network, no storage), so they can be tested.
export const PHONE = "+91 7907739375", EMAIL = "hello@techconscience.com", WA = "wa.me/917907739375";
export const DAY = 864e5, HOUR = 36e5;
export const STOP_LINE = "Type STOP anytime to stop follow-up messages.";

// Slow start: month 1..3 per week, month 4+ per day. Hard maximum 5 a day.
export const STAGES = [{ week: 1 }, { week: 2 }, { week: 3 }, { day: 1 }, { day: 2 }, { day: 3 }, { day: 4 }, { day: 5 }];
export const stageIndex = (start, now, stepsBack = 0) => Math.max(0, Math.min(STAGES.length - 1, Math.floor((now - start) / (30 * DAY))) - stepsBack);
const WEEKDAYS = { 1: [2], 2: [2, 4], 3: [1, 3, 4] };              // Tue; Tue+Thu; Mon+Wed+Thu (work days in every target country)
const SLOTS = [["Asia/Dubai", 19, 7], ["America/New_York", 12, 23], ["Asia/Dubai", 12, 41], ["America/New_York", 19, 12], ["Europe/London", 9, 34]];
export function zoned(tz, y, m, d, h, mi) {                        // local wall time -> UTC ms, daylight saving included
  const guess = Date.UTC(y, m, d, h, mi);
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" }).formatToParts(guess).map(x => [x.type, +x.value]));
  return guess - (Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - guess);
}
export function slotsOn(ms, stage, page = 1) {
  const d = new Date(ms), s = STAGES[stage];
  const n = s.day || (WEEKDAYS[s.week].includes(d.getUTCDay()) ? 1 : 0);
  return SLOTS.slice(0, n).map(([tz, h, m]) => zoned(tz, d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), h, m + (page - 1) * 17)).sort((a, b) => a - b);
}
export function dueSlot(now, stage, page = 1, grace = 40 * 6e4) {  // yesterday included: late US slots fall on the next UTC day
  return [...slotsOn(now - DAY, stage, page), ...slotsOn(now, stage, page)].find(t => t <= now && now - t < grace) || null;
}
export const isBlockError = e => [4, 9, 17, 32, 368, 613].includes(e?.code) || [2207042, 2207051, 2207050].includes(e?.error_subcode) || /spam|action.?block|restricted/i.test(e?.message || "");

const norm = t => (t || "").toUpperCase().replace(/[^A-Z\s]/g, " ").replace(/\s+/g, " ").trim();
export function matchKeyword(text, keys) {
  const w = norm(text).split(" ").filter(Boolean); if (!w.length || w.length > 6) return null;
  for (const k of keys) if (w.includes(k) || w.includes(k + "S") || w.join("") === k || (w.length === 2 && w.join("") === k)) return k;
  if (w.length <= 2) for (const k of keys) if (k.length >= 6 && w.some(x => x.length >= 5 && dist(x, k) <= 1)) return k;
  return null;
}
function dist(a, b) { const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]); for (let j = 0; j <= b.length; j++) d[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] !== b[j - 1])); return d[a.length][b.length]; }

export function findPhone(t) { const m = (t || "").match(/\+?\d[\d\s().-]{6,20}\d/g) || []; for (const x of m) { const n = x.replace(/\D/g, ""); if (n.length >= 8 && n.length <= 15 && !n.endsWith("7907739375")) return (x.trim().startsWith("+") ? "+" : "") + n; } return null; }

const R = [   // order matters: the first match wins
  ["stop", /^\s*(stop|unsubscribe|no more|stop (messages?|messaging|it)|don'?t message( me)?|leave me alone)\s*[.!]*\s*$/i],
  ["start", /^\s*start\s*[.!]*\s*$/i],
  ["delete", /\bdelete (all )?my (data|info|information|details)\b/i],
  ["bot", /\b(are|r) (you|u) (a |an )?(bot|robot|ai|human|real)|is this (a |an )?(bot|robot|ai|automated)|real person\?/i],
  ["nopickup", /((called|call|rang|phoned|emailed|sent).{0,40}(no ?(one|body)|not? (answer|reply|response)|didn'?t (answer|pick|reply)|nobody))|no ?(one|body) (picked|answered|replied|called)/i],
  ["wrongnumber", /(number|phone|email|mail).{0,25}(wrong|not work|invalid|bounc|incorrect|switched off|unreachable)|wrong number/i],
  ["complaint", /\b(complain|complaint|refund|cheated|scam|fraud|worst|terrible|money back|unhappy|disappointed)\b|already (your|a) (customer|client)|existing (customer|client)/i],
  ["other", /\b(looking for (a )?(job|work)|any vacanc|hiring\?|internship|my (cv|resume)|we (offer|provide) (seo|marketing|leads|followers)|grow your (page|account|followers)|promote your)\b/i],
  ["whatsapp", /whats ?app|\bwa\b/i],
  ["callme", /\b(call|ring|phone) me\b|(can|could) (you|someone|u) (please )?call|call ?back|schedule a call|book a call/i],
  ["contact", /\b(your|ur|the) (phone|number|contact|email|mail)|contact (number|details|info)|how (can|do) i (contact|reach|call)/i],
  ["price", /\b(price|pricing|cost|how much|rates?|charges?|quotation|fees?)\b/i],
  ["location", /\b(where are (you|u)|where.{0,12}(based|located)|location|address|office|can i (visit|come))\b/i],
  ["what", /\b(what (is|do) (you|it|this|the solution)|how does (it|this) work|what('s| is) the solution|more (info|details)|tell me more)\b/i],
  ["thanks", /^\s*(thanks?|thank you|thx|ok(ay)?|great|cool|perfect|nice|👍|🙏)[\s!.👍🙏]*$/i],
  ["hi", /^\s*(hi+|hello+|hey+|hai|salam|assalam\w*( alaikum)?|good (morning|afternoon|evening))[\s!.,👋]*$/i],
];
export const kindOf = t => (R.find(([, re]) => re.test(t || "")) || ["text"])[0];

// The conversation: need -> budget (one optional question) -> phone -> done. Returns { text, patch, lead?, urgent?, other? }
export function reply(person, text, hasText = true) {
  const p = { ...person }, patch = {}, kind = hasText ? kindOf(text) : "media", phone = findPhone(text);
  if (phone) patch.phone = p.phone = phone;
  const askNext = () => {
    if (!p.need) { patch.stage = "need"; return "What part of your business takes the most time or causes the most stress right now?"; }
    if (!p.asked_budget) { patch.stage = "budget"; patch.asked_budget = 1; return "Do you have a rough budget in mind? It's fine if you're not sure yet."; }
    if (!p.phone) { patch.stage = "phone"; return "What's the best phone number for our team to reach you? Please include your country code."; }
    patch.stage = "done"; return "";
  };
  const out = (t, extra = {}) => ({ text: t, patch, kind, ...extra });
  const phoneAsk = p.phone ? "" : "\nPlease share your number with the country code, and a good time to call.";
  switch (kind) {
    case "stop": patch.stopped = 1; return out("Done. You won't get any more follow-ups. Message us anytime if you need us.");
    case "start": patch.stopped = 0; return out("Welcome back! " + (askNext() || "How can we help?"));
    case "delete": return out("Your messages, contact details and enquiry have been deleted. Thank you for telling us.", { erase: true });
    case "bot": return out("Yes, I'm the automated assistant of Techconscience. A real person from our team handles your enquiry.\n" + askNext());
    case "nopickup": if (!p.phone) patch.stage = "phone"; return out(`Sorry about that. I've marked this as urgent for our team.${phoneAsk}`, { lead: true, urgent: "Tried to reach us, no answer" });
    case "wrongnumber": return out(`Sorry for the trouble. Phone and WhatsApp: ${PHONE}\nEmail: ${EMAIL}\nI've also told our team.${phoneAsk}`, { lead: true, urgent: "Says a contact detail is not working" });
    case "complaint": if (!p.phone) patch.stage = "phone"; return out(`I'm sorry to hear that. I'm passing this straight to our team now.${phoneAsk}`, { lead: true, urgent: "Complaint or existing customer" });
    case "other": return out(`Thanks for writing. For this, please email ${EMAIL}.`, { other: true });
    case "whatsapp": return out(`Yes, this number is on WhatsApp: ${WA}\n${p.phone ? "" : askNext()}`.trim());
    case "callme": patch.stage = p.phone ? p.stage : "phone"; return out(p.phone ? "Got it. I've asked our team to call you. What time works best, and in which city or time zone?" : `Of course.${phoneAsk}`, { lead: true, urgent: "Asked for a call" });
    case "contact": return out(`Phone and WhatsApp: ${PHONE}\nEmail: ${EMAIL}\nOr tell me here and our team will contact you.\n${askNext()}`.trim());
    case "price": return out(`It depends on what you need, so I don't want to guess a price.\n${askNext() || "Our team will talk it through with you."}`);
    case "location": return out(`Our team works online with clients in different countries. You can call or WhatsApp us on ${PHONE}.\n${askNext()}`.trim());
    case "what": return out(`We build one small custom tool around one problem in your business. The details depend on how you work, so our team explains it on a call or here.\n${askNext()}`.trim());
    case "thanks": return out(p.stage === "done" || !p.stage ? "You're welcome! Message us anytime." : askNext() || "You're welcome!");
    case "hi": return out(`Hi! ${askNext() || "Our team has your details. Anything you'd like to add?"}`);
    case "media": return out(`Thanks for sending that. I can only read text here. ${askNext() || "Could you type it for me?"}`);
  }
  // plain text: it answers whatever we asked last
  if (phone && !p.need) patch.need = p.need = person.need || "";
  else if (!p.need && !phone && (text || "").trim().length > 2) { patch.need = p.need = text.trim().slice(0, 400); }
  else if (p.stage === "budget" && !phone) patch.budget = p.budget = text.trim().slice(0, 120);
  else if (!phone && p.need && p.stage !== "phone") patch.extra = `${p.extra ? p.extra + " | " : ""}${text.trim()}`.slice(0, 600);
  else if (!phone && p.stage === "phone" && /\b(no|not|rather|don'?t|later)\b/i.test(text)) { patch.stage = "done"; return out(`No problem. You can message here, or reach us on ${PHONE} when you're ready.`, { lead: true }); }
  const q = askNext();
  if (phone) return out(q ? `Thank you, I've noted ${phone}.\n${q}` : `Thank you! I've noted ${phone}. A real person from our team will contact you.`, { lead: true });
  if (p.stage === "need" || (!person.need && p.need)) return out(`Thanks, that helps. Many owners struggle with this.\n${q}`);
  return out(q || "Thanks, I've added that for our team.", patch.stage === "done" ? { lead: !!p.phone } : {});
}
export const isOwner = (user, env) => !!user && (env.OWNERS || "").toLowerCase().split(",").includes(user.toLowerCase());
