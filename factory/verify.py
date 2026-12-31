"""Listen to a finished video with speech-to-text and compare it with the script. Usage: verify.py r001 out/r001.mp4"""
import json, pathlib, re, subprocess, sys, difflib
import numpy as np
from faster_whisper import WhisperModel
S = {s["id"]: s for s in json.load(open(pathlib.Path(__file__).parent.parent / "content/scripts.json"))}
N = {"0":"zero","5":"five","14":"fourteen","40":"forty","3":"three","8":"eight"}
w = lambda t: [N.get(x, x) for x in re.sub(r"[^a-z0-9 ]", " ", t.lower().replace("'", "").replace("’", "")).split()]
pcm = lambda f: np.frombuffer(subprocess.run(["ffmpeg", "-v", "error", "-i", f, "-ac", "1", "-ar", "16000", "-f", "f32le", "-"], capture_output=True, check=True).stdout, np.float32)
m = WhisperModel("base.en", device="cpu", compute_type="int8"); bad = 0
for i, f in zip(sys.argv[1::2], sys.argv[2::2]):
    said = w(" ".join(x.text for x in m.transcribe(pcm(f))[0])); want = w(" ".join(l for c in S[i]["scenes"] for l in c["say"]))
    r = difflib.SequenceMatcher(None, want, said, autojunk=False).ratio(); bad += r < .88; print(i, f"{r:.0%} match"); 
    if r < 1: print("  heard:", " ".join(said)[:900])
sys.exit(bool(bad))
