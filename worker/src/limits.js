// Fixed-window counters (spec §6 step 3). state = { [bucket]: { start, n } }. Pure: returns a new state.
// count: false only peeks: ok means "one more attempt is allowed".
export function check(state, bucket, limit, windowMs, now, { count = true } = {}) {
  let w = state[bucket];
  if (!w || now - w.start >= windowMs) w = { start: now, n: 0 };
  const n = count ? w.n + 1 : w.n;
  const over = count ? n > limit : n >= limit;
  return {
    ok: !over,
    retryAfter: over ? Math.ceil((w.start + windowMs - now) / 1000) : 0,
    state: { ...state, [bucket]: { start: w.start, n } },
  };
}

// Rate-limit key per client network: an IPv6 user owns a whole /64, so rotating addresses inside it doesn't reset the counters.
export function ipKey(ip) {
  if (!ip.includes(":") || ip.includes(".")) return ip;
  const [a, b = ""] = ip.split("::");
  const head = a ? a.split(":") : [];
  const tail = b ? b.split(":") : [];
  const fill = 8 - head.length - tail.length;
  if (fill < 0) return ip;
  const g = [...head, ...Array(fill).fill("0"), ...tail];
  return g.slice(0, 4).map((x) => parseInt(x, 16).toString(16)).join(":") + "::/64";
}
