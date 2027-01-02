"""Free AIs with backup: chat() tries each one that has a key and moves on after any error, limit or bad answer.
Run directly to test every key. Error texts are never printed in full, because this repo's logs are public."""
import json, os, re, sys, urllib.error, urllib.request
# name: (secret, address, preferred models in order; the first one the provider really offers is used)
P = {
    "gemini": ("GEMINI_API_KEY", "https://generativelanguage.googleapis.com/v1beta/openai", ["gemini-3.5-flash", "gemini-3-flash", "gemini-flash-latest", "flash"]),
    "groq": ("GROQ_API_KEY", "https://api.groq.com/openai/v1", ["gpt-oss-120b", "llama-4-maverick", "qwen3", "llama-3.3-70b"]),
    "cerebras": ("CEREBRAS_API_KEY", "https://api.cerebras.ai/v1", ["gpt-oss-120b", "qwen-3", "glm", "llama"]),
    "openrouter": ("OPENROUTER_API_KEY", "https://openrouter.ai/api/v1", ["deepseek", "gpt-oss", "qwen", "llama", "gemma", ""]),
    "mistral": ("MISTRAL_API_KEY", "https://api.mistral.ai/v1", ["mistral-medium-latest", "mistral-large-latest", "mistral-small-latest"]),
    "nvidia": ("NVIDIA_API_KEY", "https://integrate.api.nvidia.com/v1", ["deepseek-v3", "gpt-oss-120b", "qwen3", "llama-3.3", "nemotron"]),
    "zai": ("ZAI_API_KEY", "https://api.z.ai/api/paas/v4", None),
    "cohere": ("COHERE_API_KEY", "https://api.cohere.ai/compatibility/v1", None),
    "huggingface": ("HF_TOKEN", "https://router.huggingface.co/v1", ["gpt-oss-120b", "deepseek-v3", "qwen3", "llama-3.3"]),
    "cloudflare": ("CLOUDFLARE_API_TOKEN", "https://api.cloudflare.com/client/v4/accounts/{}/ai/v1".format(os.environ.get("CF_ACCOUNT_ID", "")), None),
}
FIXED = {"zai": "glm-4.5-flash", "cohere": "command-a-03-2025", "cloudflare": "@cf/meta/llama-3.3-70b-instruct-fp8-fast"}
BAD = ("embed", "vision", "tts", "whisper", "guard", "image", "audio", "rerank", "ocr", "moderation", "live", "safety", "reward", "coder", "-vl")
def ready(): return [n for n, (k, *_) in P.items() if os.environ.get(k)]
def http(name, path, body=None, timeout=120):
    h = {"Authorization": "Bearer " + os.environ[P[name][0]].strip(), "Content-Type": "application/json", "User-Agent": "Mozilla/5.0 (techconscience-autopilot)", "Accept": "application/json"}
    try: return json.load(urllib.request.urlopen(urllib.request.Request(P[name][1] + path, json.dumps(body).encode() if body else None, h), timeout=timeout))
    except urllib.error.HTTPError as e: raise RuntimeError(f"HTTP {e.code}") from None
    except Exception as e: raise RuntimeError(type(e).__name__) from None
_m = {}
def models(name):
    if name in FIXED: return [FIXED[name]]
    if name not in _m:
        ids = [re.sub("^models/", "", m.get("id", "")) for m in http(name, "/models", timeout=30)["data"]]
        ids = [i for i in ids if not any(b in i.lower() for b in BAD) and (name != "openrouter" or i.endswith(":free"))]   # never a paid model
        _m[name] = list(dict.fromkeys(i for p in P[name][2] for i in ids if p in i.lower()))[:3]
    return _m[name]
def parse(t):
    t = re.sub(r"(?s)<think>.*?</think>", "", t); return json.loads(t[t.index("{"): t.rindex("}") + 1])
def chat(system, user, check=None, skip=(), only=None, tokens=6000, temp=.8):
    """Returns (answer as a dict, name of the AI). check(answer) may raise to reject an answer."""
    errs = []
    for n in only or [x for x in ready() if x not in skip]:
        try: ms = models(n)
        except RuntimeError as e: errs.append(f"{n}: {e}"); continue
        if not ms: errs.append(f"{n}: no free model")
        for m in ms:
            try:
                r = http(n, "/chat/completions", {"model": m, "max_tokens": tokens, "temperature": temp, "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}]})
                a = parse(r["choices"][0]["message"].get("content") or ""); check and check(a); return a, n
            except RuntimeError as e: errs.append(f"{n}: {e}")
            except Exception as e: errs.append(f"{n}: unusable answer ({type(e).__name__}: {str(e)[:90]})" if isinstance(e, AssertionError) else f"{n}: unusable answer")
    raise RuntimeError("no free AI gave a usable answer. " + "; ".join(errs))
def test():
    out = {}
    for n in ready():
        try: chat("Answer only with JSON.", 'Return {"ok": true}', only=[n], tokens=1500, temp=0, check=lambda a: a["ok"]); out[n] = "ok"
        except RuntimeError as e: out[n] = str(e).split(f"{n}: ")[-1][:40]
    return out
if __name__ == "__main__":
    t = test(); [print(f"{'OK  ' if v == 'ok' else 'FAIL'} {k}{'' if v == 'ok' else ': ' + v}") for k, v in t.items()]
    print("Not added:", ", ".join(n for n in P if n not in t) or "none"); sys.exit(sum(v == "ok" for v in t.values()) < 2)
