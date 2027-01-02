"""Writes new reel scripts with the free AIs when few are left. One AI writes, a different one checks, and plain code checks the format.
Only scripts that pass everything are added to content/scripts.json. Usage: python ops/writer.py [how many]"""
import difflib, json, os, pathlib, re, sys
import ai
R = pathlib.Path(__file__).parent.parent; F = R / "content/scripts.json"; S = json.load(open(F)); T = json.load(open(R / "content/topics.json"))
B = R / "content/built.json"; built = set(json.load(open(B))) if B.exists() else set(); D = R / "content/decision.json"; dec = json.load(open(D)) if D.exists() else {}
VOICES = ["am_michael", "af_heart", "bm_george", "bf_emma"]
RULES = """You write 35 to 50 second vertical video scripts for Techconscience, which builds small custom software for business owners in the UAE, Saudi Arabia, the UK and the USA.
Spoken style: simple international English, short sentences, talking to one owner ("you"). Order: a hook, the daily-life pain with small real details, why the usual fix is slow or costly, then "We have a solution for this." and one hint of the result. Most of the time goes to the problem.
Never: say what the solution is or how it works, product names, the words "white label", jargon, made-up results, percentages, statistics, testimonials, real company names, religion, politics, prices of our service.
MOST IMPORTANT: every scene is one screen, and the screen must SHOW what the voice says at that moment. If the voice says email, show mail. If it says sheet, show sheet. If it names a person, item or amount, the same words are on the screen.
Return JSON {"kw": KEYWORD, "scenes": [...]} with 7 to 10 scenes. The first is title, the one before the last is notify, the last is end. Use at least one sheet or mail, at least one phone and at least one list. Every scene has "say": a list of 1 or 2 short spoken sentences. Numbers in "say" are written as words. Screen types:
{"type":"title","text":"Who still\\n*owes you*\\nmoney?","say":[...]}  (2 or 3 lines of at most 18 letters, one part in *stars*)
{"type":"phone","clock":"10:12","name":"Oak Furniture","hist":[["day","Today","9:58"],["o","sent earlier"],["i","received earlier"]],"events":[["type",0.08,0.5,"message the phone owner types"],["in",0.7,"reply that arrives"]],"say":[...]}  (numbers are 0 to 1 through the scene, in rising order; messages at most 45 letters)
{"type":"sheet","clock":"Tue 9:10","file":"Orders NEW (2)","cols":["Name","Needs","Price sent?"],"rows":[["Ben T.","3 desks","Yes"],...],"events":[["cell",0.15,0.35,5,0,"Maya"]],"say":[...]}  (exactly 3 columns, 6 to 8 rows, cells at most 15 letters, events may be []; cell = start, end, row number, column number, typed text, and that cell must be "" in rows)
{"type":"mail","clock":"Tue 9:12","search":"invoice lina","rows":[["Sender","Subject","Preview","3 Dec"],...],"say":[...]}  (4 or 5 rows, each part at most 26 letters)
{"type":"list","app":"Today","title":"Who owes me","rows":[["Lina Interiors","Kitchen job","31 days late","bad","$2,400"],...],"say":[...]}  (2 or 3 rows: name, detail, tag, colour ok/warn/bad, optional amount; each at most 17 letters)
{"type":"notify","day":"Tuesday","clock":"9:00","title":"3 customers are late","text":"See who, how much, how late","say":["We have a solution for this. ..."]}
{"type":"end","say":["Just message us, or call this number, ..."]}"""
def need(c, m): assert c, m
def check(a, kw):
    sc = a["scenes"]; need(a["kw"] == kw, "keyword"); need(7 <= len(sc) <= 10, "scene count"); ty = [s["type"] for s in sc]
    need(ty[0] == "title" and ty[-2:] == ["notify", "end"] and "end" not in ty[:-1], "order"); need({"phone", "list"} <= set(ty) and {"sheet", "mail"} & set(ty), "screen mix")
    for s in sc:
        need(1 <= len(s["say"]) <= 2 and all(isinstance(x, str) and 3 < len(x) < 150 for x in s["say"]), "spoken lines"); t = s["type"]; st = lambda v, n: need(isinstance(v, str) and len(v) <= n, f"{t} text too long")
        if t == "title": need(s["text"].count("*") == 2 and 2 <= len(s["text"].split("\n")) <= 3, "title"); [st(x, 20) for x in s["text"].split("\n")]
        elif t == "phone":
            st(s["clock"], 5); st(s["name"], 20); s.setdefault("hist", []); need(s["events"] or s["hist"], "empty chat"); last = 0
            for h in s["hist"]: need(h[0] in ("day", "o", "i") and len(h) == (3 if h[0] == "day" else 2), "chat history"); st(h[1], 60)
            for e in s["events"]: need((e[0] == "type" and len(e) == 4 and e[2] - e[1] >= .1) or (e[0] == "in" and len(e) == 3), "chat event"); need(last <= e[1] and e[-2] <= .95, "chat timing"); last = e[-2]; st(e[-1], 60)
        elif t == "sheet":
            st(s["file"], 24); need(len(s["cols"]) == 3 and 6 <= len(s["rows"]) <= 8, "sheet size"); [st(c, 16) for r in [s["cols"], *s["rows"]] for c in r]; need(all(len(r) == 3 for r in s["rows"]), "sheet row"); s["widths"] = [330, 330, 280]
            for e in s.setdefault("events", []): need(e[0] == "cell" and len(e) == 6 and 0 <= e[1] < e[2] <= .95 and s["rows"][e[3]][e[4]] == "", "sheet event"); st(e[5], 16)
        elif t == "mail": need(4 <= len(s["rows"]) <= 5 and all(len(r) == 4 for r in s["rows"]), "mail"); st(s["search"], 20); [st(c, 30) for r in s["rows"] for c in r]
        elif t == "list": need(2 <= len(s["rows"]) <= 3, "list size"); st(s["title"], 20); st(s["app"], 12); [(need(len(r) in (4, 5) and r[3] in ("ok", "warn", "bad"), "list row"), [st(c, 20) for c in r]) for r in s["rows"]]; s.pop("reveal", None); s.pop("at", None)
        elif t == "notify": st(s["title"], 26); st(s["text"], 40); need("solution" in " ".join(s["say"]).lower(), "solution line")
        else: need(t == "end", "unknown screen")
    say = " ".join(x for s in sc for x in s["say"]); need(75 <= len(say.split()) <= 135, f"{len(say.split())} words"); need(not re.search(r"\d|%", say), "digits in speech")
    need(not re.search(r"white.?label|\bMVP|\bAPI\b|\bCRM\b|guarantee|percent|testimonial|automation|artificial intelligence|\bAI\b|https?:|www\.", json.dumps(a), re.I), "banned word"); need("message us" in say.lower(), "no call to action")
    for o in S: need(difflib.SequenceMatcher(None, say.lower(), " ".join(x for s in o["scenes"] for x in s["say"]).lower(), autojunk=False).ratio() < .6, "too close to " + o["id"])
JUDGE = """You are a strict video editor. For each scene compare the spoken lines with what the screen shows at that moment. Reject when a spoken person, item, amount, day or place (email, sheet, chat) is not on that scene's screen, when facts change between scenes, when it reveals how the solution works, when it contains an unbelievable claim, or when the English sounds unnatural. Answer only JSON {"ok": true or false, "problems": ["short"]}."""
def pick():
    n = {k: sum(s["kw"] == k for s in S) for k in T}; w = dec.get("topics", {}); return min(T, key=lambda k: (n[k] / max(.5, min(1.5, w.get(k, 1))), k))
if __name__ == "__main__":
    left = len([s for s in S if s["id"] not in built]); want = int(sys.argv[1]) if len(sys.argv) > 1 else max(0, min(3, 10 - left)); print(f"{left} scripts left, writing {want}"); made = 0
    for i in range(want):
        kw = pick(); notes = ""; recent = [" ".join(s["scenes"][0]["say"]) for s in S[-20:]]; ok = None
        for _ in range(3):
            try:
                a, who = ai.chat(RULES, f'KEYWORD: {kw}. Problem: {T[kw]["title"]}. Choose one kind of business and one clear moment.\nDo not reuse these openings: {json.dumps(recent)}\nStyle notes: {json.dumps(dec.get("notes", []))}\n{notes}', check=lambda a: check(a, kw))
                v, judge = ai.chat(JUDGE, json.dumps(a), skip=(who,), temp=.1, tokens=3000, check=lambda v: need(isinstance(v["ok"], bool), "verdict"))
            except RuntimeError as e: print(e); continue
            if v["ok"]: ok = a; break
            notes = "An editor rejected the last try: " + "; ".join(map(str, v.get("problems", [])))[:600]; print(f"{kw}: {judge} rejected {who}'s script")
        if not ok: print(kw, "skipped this time"); continue
        ids = [int(s["id"][1:]) for s in S if s["id"][0] == "a"]; S.append({"id": f"a{max(ids, default=0) + 1:03}", "kw": kw, "voice": VOICES[len(S) % 4], "theme": len(S) % 2, "scenes": ok["scenes"]}); made += 1; print(f"{S[-1]['id']} {kw}: written by {who}, checked by {judge}")
    if made: json.dump(S, open(F, "w"), ensure_ascii=False, indent=1)
