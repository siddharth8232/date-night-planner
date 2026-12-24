import { test } from "node:test";
import assert from "node:assert/strict";
import { lockedFor, recentFailures, LOCK_WINDOW_MS } from "../src/lockout.js";

const now = 100_000_000;
const fiveFailures = [now - 600_000, now - 4000, now - 3000, now - 2000, now - 1000];

test("open with fewer than 5 failures in the last hour", () => {
  assert.equal(lockedFor([now - 4000, now - 3000, now - 2000, now - 1000], now), 0);
});

test("the 5th failure locks until the oldest one is an hour old", () => {
  assert.equal(lockedFor(fiveFailures, now), 3000);
});

test("failures an hour old or more don't count", () => {
  const f = [now - LOCK_WINDOW_MS, now - 4000, now - 3000, now - 2000, now - 1000];
  assert.equal(lockedFor(f, now), 0);
  assert.deepEqual(recentFailures(f, now), [now - 4000, now - 3000, now - 2000, now - 1000]);
});

test("the lock ends by itself", () => {
  assert.equal(lockedFor(fiveFailures, now + 3_000_000), 0);
});
