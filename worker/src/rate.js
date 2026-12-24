import { DurableObject } from "cloudflare:workers";
import { check } from "./limits.js";

// One object per client IP (spec §6 step 3).
// ponytail: counters live in memory and reset if Cloudflare evicts an idle object. Slow guessing is
// still capped by the stored per-plan lockout and the 32-byte owner key. Store them if that ever matters.
export class RateDO extends DurableObject {
  counters = {};

  hit(bucket, limit, windowMs, count = true) {
    const r = check(this.counters, bucket, limit, windowMs, Date.now(), { count });
    this.counters = r.state;
    return { ok: r.ok, retryAfter: r.retryAfter };
  }
}
