"""Factory run: build only what the slow schedule needs, check the audio, store in Cloudflare KV. STOCK_TARGET finished reels are kept ready."""
import json, os, pathlib, subprocess, sys
ROOT = pathlib.Path(__file__).parent.parent; S = json.load(open(ROOT / "content/scripts.json")); T = json.load(open(ROOT / "content/topics.json"))
TAGS = {"default": "#businessowner #smallbusiness #operations #businesstips #entrepreneur"}
def caption(s):
    hook = " ".join(s["scenes"][0]["say"]); g = T[s["kw"]]["guide"]
    return f"{hook}\n\n{T[s['kw']]['title']}: {g[-1]}\n\nComment {s['kw']} and I'll send you the free checklist.\nMessage us, or WhatsApp/call +91 7907739375\n\n{TAGS['default']}"
kv = lambda *a: subprocess.run(["npx", "wrangler", "kv", "key", *a, "--binding", "STATE", "--remote"], cwd=ROOT / "worker", check=True, capture_output=True, text=True).stdout
if __name__ == "__main__":
    out = kv("list", "--prefix", "media:"); have = {k["name"][6:] for k in json.loads(out[out.index("["):])}
    done_file = ROOT / "content/built.json"; done = set(json.load(open(done_file))) if done_file.exists() else set()
    need = max(0, int(os.environ.get("STOCK_TARGET", "4")) - len(have)); todo = [s for s in S if s["id"] not in done | have][:min(need, 2)]
    print(f"ready {len(have)}, building {len(todo)}, scripts left {len([s for s in S if s['id'] not in done | have])}")
    for s in todo:
        mp4 = ROOT / f"out/{s['id']}.mp4"
        subprocess.run([sys.executable, "factory/build.py", s["id"]], cwd=ROOT, check=True)
        subprocess.run([sys.executable, "factory/verify.py", s["id"], str(mp4)], cwd=ROOT, check=True)
        kv("put", f"media:{s['id']}", "--path", str(mp4), "--metadata", json.dumps({"kw": s["kw"], "page": s.get("page", 1), "n": S.index(s), "caption": caption(s)}))
        done.add(s["id"]); json.dump(sorted(done), open(done_file, "w"))
