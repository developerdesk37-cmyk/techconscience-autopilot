// Web push without a payload: the phone gets a wake-up and then reads the alert from the private dashboard. No personal data passes through push servers.
const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const enc = o => b64(new TextEncoder().encode(JSON.stringify(o)));
export async function newKeys() {
  const k = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  return { priv: await crypto.subtle.exportKey("jwk", k.privateKey), pub: b64(await crypto.subtle.exportKey("raw", k.publicKey)) };
}
export async function send(keys, endpoint) {
  const key = await crypto.subtle.importKey("jwk", keys.priv, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const body = `${enc({ typ: "JWT", alg: "ES256" })}.${enc({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 43200, sub: "mailto:hello@techconscience.com" })}`;
  const sig = b64(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, new TextEncoder().encode(body)));
  return (await fetch(endpoint, { method: "POST", headers: { authorization: `vapid t=${body}.${sig}, k=${keys.pub}`, ttl: "86400", urgency: "high", "content-length": "0" } })).status;
}
