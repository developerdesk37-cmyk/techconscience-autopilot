"""Daily check, weekly review and monthly council. Reads only numbers (KV "stats", written by the worker, holds no names, phones or messages).
Writes KV "report" for the private dashboard. The council may change content/decision.json within fixed limits. Usage: review.py daily|weekly|council"""
import datetime, json, os, pathlib, re, subprocess, sys, urllib.request
import ai
R = pathlib.Path(__file__).parent.parent; T = json.load(open(R / "content/topics.json")); S = {s["id"]: s for s in json.load(open(R / "content/scripts.json"))}
def kv(*a): return subprocess.run(["npx", "wrangler", "kv", "key", *a, "--binding", "STATE", "--remote"], cwd=R / "worker", capture_output=True, text=True)
def get(k):
    r = kv("get", k, "--text")
    try: return json.loads(r.stdout[r.stdout.index("{"):])
    except Exception: return {}
def failed():
    q = f"https://api.github.com/repos/{os.environ['GITHUB_REPOSITORY']}/actions/runs?status=failure&per_page=20&created=%3E{(datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(hours=26)):%Y-%m-%dT%H:%M:%SZ}"
    return sorted({r["name"] for r in json.load(urllib.request.urlopen(urllib.request.Request(q, headers={"Authorization": "Bearer " + os.environ["GITHUB_TOKEN"]}), timeout=30))["workflow_runs"]})
def table(st):
    t = {}
    for p in st.get("posts", []):
        r = t.setdefault(S.get(p["reel"], {}).get("kw", "?"), {"reels": 0, "reach": 0, "shares": 0, "comments": 0}); s = p.get("stats") or {}; r["reels"] += 1
        for k in ("reach", "shares", "comments"): r[k] += s.get(k, 0)
    for k, n in st.get("leads_by_kw", {}).items(): t.setdefault(k or "?", {"reels": 0, "reach": 0, "shares": 0, "comments": 0})["leads"] = n
    return t
if __name__ == "__main__":
    mode = sys.argv[1]; now = datetime.datetime.now(datetime.timezone.utc); rep = get("report"); st = get("stats"); rep["at"] = int(now.timestamp() * 1000); rep["problems"] = []
    try: rep["problems"] += [f"The job '{n}' failed on GitHub." for n in failed()]
    except Exception: rep["problems"].append("GitHub could not be checked today.")
    if mode in ("weekly", "council"):
        k = ai.test(); rep["ai"] = k; dead = [n for n, v in k.items() if v != "ok"]; print("AI keys:", k)
        if dead: rep["problems"].append("These free AI keys do not answer: " + ", ".join(dead) + ".")
        if len(k) - len(dead) < 2: rep["problems"].append("Fewer than 2 free AIs work, so new scripts cannot be written and checked.")
    data = table(st); n = len(st.get("posts", []))
    if mode == "weekly":
        text = f"{st.get('week', 0)} reels posted in 7 days. {st.get('leads_week', 0)} new leads."
        if n >= 3:
            try: a, _ = ai.chat('You explain results to a busy owner in simple English. Use only the numbers given. At most 4 short sentences. Answer JSON {"text": "..."}.', json.dumps({"totals": text, "by_topic": data}), temp=.3, check=lambda a: a["text"][5]); text = a["text"]
            except RuntimeError as e: print(e)
        rep["week"] = {"at": rep["at"], "text": text}
    if mode == "council":
        if n < 12: rep["council"] = {"at": rep["at"], "text": f"Only {n} reels posted so far. The council needs at least 12 before it changes anything."}
        else:
            ask = json.dumps({"by_topic": data, "keywords": list(T)}); sysm = 'You plan Instagram reels for business owners. Use only the numbers given; small samples mean small changes. Answer JSON {"topics": {"KEYWORD": weight from 0.7 to 1.3}, "notes": [up to 3 short writing tips], "why": "one sentence"}.'; ideas = []
            def okc(a): assert isinstance(a["topics"], dict) and all(isinstance(v, (int, float)) for v in a["topics"].values()) and isinstance(a["notes"], list) and isinstance(a["why"], str), "format"
            for name in ai.ready()[:5]:
                try: ideas.append(ai.chat(sysm, ask, check=okc, only=[name], temp=.5)[0])
                except RuntimeError as e: print(e)
            try:
                if len(ideas) < 2: raise RuntimeError("fewer than 2 AIs answered")
                d, _ = ai.chat(sysm + " You are the judge: compare the ideas, reject weak ones, and give one final decision.", ask + "\nIDEAS: " + json.dumps(ideas), check=okc, temp=.2)
                old = json.load(open(R / "content/decision.json"))["topics"] if (R / "content/decision.json").exists() else {}
                clamp = lambda k, v: round(max(.5, min(1.5, max(old.get(k, 1) - .3, min(old.get(k, 1) + .3, v)))), 2)
                clean = lambda x: re.sub(r"https?:\S+|[@#]\S+|\+?\d[\d ]{6,}", "", str(x))[:160]
                json.dump({"month": f"{now:%Y-%m}", "topics": {k: clamp(k, v) for k, v in d["topics"].items() if k in T}, "notes": [clean(x) for x in d["notes"][:3]], "why": clean(d["why"])}, open(R / "content/decision.json", "w"), indent=1); rep["council"] = {"at": rep["at"], "text": clean(d["why"])}
            except RuntimeError as e: print(e); rep["council"] = {"at": rep["at"], "text": "The free AIs could not agree this month, so nothing was changed."}
    f = pathlib.Path("/tmp/report.json"); f.write_text(json.dumps(rep)); r = kv("put", "report", "--path", str(f)); print("report saved" if r.returncode == 0 else "report NOT saved", "- problems:", len(rep["problems"])); sys.exit(r.returncode)
