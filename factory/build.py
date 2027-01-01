"""Build one reel: script -> English voice (Kokoro, free) -> animated screens -> 1080x1920 MP4 with captions.
Usage: python factory/build.py r001 [--out out] [--stills]"""
import argparse, json, os, pathlib, re, subprocess
import numpy as np, soundfile as sf
from kokoro_onnx import Kokoro
from playwright.sync_api import sync_playwright

HERE = pathlib.Path(__file__).parent; ROOT = HERE.parent; FPS = 24
MODELS = pathlib.Path(os.environ.get("KOKORO_DIR", "models"))

def chunks(text, limit=50):
    """Captions of at most two short lines: one sentence at a time, long ones split into even parts (no lonely last word)."""
    out = []
    for sent in re.findall(r"[^.?!]+[.?!]+(?:\s|$)|[^.?!]+$", text):
        words = sent.split(); n = -(-len(sent.strip()) // limit); target = len(sent) / max(n, 1); part = ""
        for i, w in enumerate(words):
            part = f"{part} {w}".strip(); left = len(" ".join(words[i + 1:]))
            if left and n > 1 and (len(part) >= target - 4 or (part[-1] in ",;" and len(part) > target * .6)) and left > 9: out.append(part); part = ""
        if part: out.append(part)
    return out

def trim(a, sr):
    idx = np.where(np.abs(a) > 0.006)[0]
    return a[max(0, idx[0] - int(.02 * sr)): idx[-1] + int(.06 * sr)] if len(idx) else a

_k = None
def voice(script, wav):
    global _k
    k = _k = _k or Kokoro(str(MODELS / "kokoro-v1.0.onnx"), str(MODELS / "voices-v1.0.bin"))
    lang = "en-gb" if script["voice"].startswith("b") else "en-us"
    parts, t, scenes, caps = [], 0.0, [], []
    for i, sc in enumerate(script["scenes"]):
        start = t
        for line in sc["say"]:
            a, sr = k.create(line, voice=script["voice"], speed=1.06, lang=lang)
            a = trim(a, sr); dur = len(a) / sr; cs = chunks(line); tot = sum(len(c) for c in cs); u = t
            for c in cs:
                d = dur * len(c) / tot; caps.append({"text": c, "start": u, "end": u + d}); u += d
            gap = .24; parts += [a, np.zeros(int(gap * sr), np.float32)]; t += dur + int(gap * sr) / sr; caps[-1]["end"] = t
        if i == len(script["scenes"]) - 1:
            parts.append(np.zeros(int(1.3 * sr), np.float32)); t += 1.3
        scenes.append({"start": start, "end": t})
    mix = np.concatenate(parts)
    for sc, tm in zip(script["scenes"], scenes):          # quiet key and click sounds for the screen-recording style
        for e in sc.get("events") or [["type", .03 + j * .235, .16 + j * .235, m[1]] for j, m in enumerate(sc.get("msgs", [])) if m[0] == "me"]:
            if e[0] not in ("type", "cell", "search"): continue
            D = tm["end"] - tm["start"]; n = len(e[3] if e[0] in ("type", "search") else e[5]); rng = np.random.default_rng(len(mix))
            for k in range(n + 1):
                i = int((tm["start"] + D * (e[1] + (e[2] - e[1]) * k / n)) * sr); m = int(.018 * sr); v = .035 if k < n else .06
                if i + m < len(mix): mix[i:i + m] += (rng.normal(0, 1, m) * np.exp(-np.linspace(0, 7, m)) * v * rng.uniform(.6, 1)).astype(np.float32)
    sf.write(wav, mix, sr)
    return {"scenes": scenes, "caps": caps, "duration": t}

def build(script, out, stills=False):
    out = pathlib.Path(out); out.mkdir(parents=True, exist_ok=True)
    wav, mp4 = out / f"{script['id']}.wav", out / f"{script['id']}.mp4"
    tm = voice(script, wav)
    with sync_playwright() as p:
        b = p.chromium.launch(channel=os.environ.get("BROWSER_CHANNEL") or None, args=["--force-color-profile=srgb", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--allow-file-access-from-files"])
        pg = b.new_page(viewport={"width": 1080, "height": 1920}); real = all(s["type"] in ("title", "phone", "sheet", "mail", "list", "chat", "hint", "notify", "end") for s in script["scenes"])   # realistic devices; other screen types still use the flat style
        pg.goto((HERE / ("real.html" if real else "scene.html")).resolve().as_uri())
        pg.evaluate("x => setup(x)", {"script": script, "time": tm})
        # layout check: nothing may be wider than the frame or cut off inside a phone screen
        bad = []
        for i, s in enumerate(tm["scenes"]):
            pg.evaluate("t => seek(t)", s["end"] - .05)
            bad += [f"scene {i}: {x}" for x in pg.evaluate("""() => [...document.querySelectorAll('.b,.li b,.li span,.li s,.ban b,.ban p,.tr>div,#cap,#big>div')].filter(e => e.clientWidth && e.scrollWidth > e.clientWidth + 3).map(e => e.textContent.slice(0, 40))""")]
            if stills: pg.screenshot(path=str(out / f"{script['id']}_{i}.jpg"), type="jpeg", quality=80)
        if bad: raise SystemExit(f"{script['id']} layout problem: {bad}")
        if stills: b.close(); return tm
        ff = subprocess.Popen(["ffmpeg", "-y", "-v", "error", "-f", "image2pipe", "-framerate", str(FPS), "-c:v", "mjpeg", "-i", "-", "-i", str(wav),
            "-vf", "hqdn3d=1.5:1.5:3:3,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p", "-af", "loudnorm=I=-15:TP=-1.5:LRA=11,aresample=48000", "-c:v", "libx264", "-preset", "medium", "-crf", "23", "-maxrate", "4500k", "-bufsize", "9000k", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
            "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", "-shortest", str(mp4)], stdin=subprocess.PIPE)
        for f in range(int(tm["duration"] * FPS)):
            pg.evaluate("t => seek(t)", f / FPS); f % 100 or print("frame", f, flush=True); ff.stdin.write(pg.screenshot(type="jpeg", quality=92))
        ff.stdin.close()
        if ff.wait(): raise SystemExit("ffmpeg failed")
        b.close()
    size = mp4.stat().st_size
    if size > 20_000_000 or not 15 < tm["duration"] < 88: raise SystemExit(f"bad result: {size} bytes, {tm['duration']:.0f}s")
    print(f"{script['id']} {tm['duration']:.1f}s {size/1e6:.1f} MB"); return tm

if __name__ == "__main__":
    a = argparse.ArgumentParser(); a.add_argument("ids", nargs="+"); a.add_argument("--out", default="out"); a.add_argument("--stills", action="store_true"); a = a.parse_args()
    S = {s["id"]: s for s in json.load(open(ROOT / "content/scripts.json"))}
    for i in (S if a.ids == ["all"] else a.ids): build(S[i], a.out, a.stills)
