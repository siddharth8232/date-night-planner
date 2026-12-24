// Server-side Turnstile check (spec §3). Fails closed: any doubt means false.
export async function turnstileOk(secret, token, ip, fetchFn = fetch) {
  if (typeof token !== "string" || !token || token.length > 2048) return false;
  const body = new FormData();
  body.append("secret", secret);
  body.append("response", token);
  body.append("remoteip", ip);
  try {
    const r = await fetchFn("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body, signal: AbortSignal.timeout(5000) });
    if (!r.ok) return false;
    const j = await r.json();
    return j.success === true;
  } catch {
    return false;
  }
}
