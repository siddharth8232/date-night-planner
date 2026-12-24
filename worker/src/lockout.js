// Per-plan login lockout (spec §3): 5 failed tries in a rolling hour.
export const LOCK_WINDOW_MS = 60 * 60 * 1000;
export const LOCK_MAX = 5;

export function recentFailures(failures, now) {
  return failures.filter((t) => now - t < LOCK_WINDOW_MS);
}

// Seconds until the plan accepts logins again; 0 means open.
export function lockedFor(failures, now) {
  const recent = recentFailures(failures, now);
  if (recent.length < LOCK_MAX) return 0;
  return Math.ceil((recent[recent.length - LOCK_MAX] + LOCK_WINDOW_MS - now) / 1000);
}
