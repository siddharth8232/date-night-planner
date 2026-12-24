// Sessions (spec §3): base64url("planId.role.exp") + "." + HMAC-SHA256, valid 90 days.
const enc = new TextEncoder();
const dec = new TextDecoder();
export const SESSION_MS = 90 * 24 * 60 * 60 * 1000;

export function b64u(bytes) {
  let s = "";
  for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function unb64u(s) {
  return Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
}

const hmacKey = (secret) =>
  crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);

export function randomId(bytes) {
  return b64u(crypto.getRandomValues(new Uint8Array(bytes)));
}

export async function signSession(secret, planId, role, now) {
  const payload = b64u(enc.encode(`${planId}.${role}.${now + SESSION_MS}`));
  const sig = await crypto.subtle.sign("HMAC", await hmacKey(secret), enc.encode(payload));
  return `${payload}.${b64u(sig)}`;
}

// Returns "host" | "guest", or null for anything wrong: bad signature, other plan, expired, garbage.
export async function verifySession(secret, token, planId, now) {
  const [payload, sig, extra] = String(token ?? "").split(".");
  if (!payload || !sig || extra !== undefined) return null;
  let ok = false;
  try {
    ok = await crypto.subtle.verify("HMAC", await hmacKey(secret), unb64u(sig), enc.encode(payload));
  } catch {
    return null;
  }
  if (!ok) return null;
  const parts = dec.decode(unb64u(payload)).split(".");
  if (parts.length !== 3) return null;
  const [p, role, exp] = parts;
  if (p !== planId || (role !== "host" && role !== "guest") || !(Number(exp) > now)) return null;
  return role;
}

// Constant-time compare of two random keys, with no awaits (a Durable Object method stays one step).
export function sameKey(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || !a || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// Constant-time compare of two secrets (via their SHA-256). An empty secret never matches.
export async function sameSecret(a, b) {
  if (!a || !b) return false;
  const [x, y] = await Promise.all([a, b].map((s) => crypto.subtle.digest("SHA-256", enc.encode(String(s)))));
  const u = new Uint8Array(x);
  const w = new Uint8Array(y);
  let diff = 0;
  for (let i = 0; i < u.length; i++) diff |= u[i] ^ w[i];
  return diff === 0;
}
