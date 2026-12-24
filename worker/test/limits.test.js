import { test } from "node:test";
import assert from "node:assert/strict";
import { check, ipKey } from "../src/limits.js";

test("allows up to the limit, then blocks with a retry time", () => {
  let s = {};
  for (let i = 0; i < 3; i++) {
    const r = check(s, "login", 3, 60_000, 1000);
    assert.equal(r.ok, true);
    s = r.state;
  }
  const r = check(s, "login", 3, 60_000, 31_000);
  assert.equal(r.ok, false);
  assert.equal(r.retryAfter, 30);
});

test("a new window starts fresh", () => {
  const s = check({}, "all", 1, 60_000, 0).state;
  assert.equal(check(s, "all", 1, 60_000, 30_000).ok, false);
  assert.equal(check(s, "all", 1, 60_000, 60_000).ok, true);
});

test("peeking doesn't count, and blocks once the limit is used", () => {
  let s = {};
  for (let i = 0; i < 5; i++) s = check(s, "owner", 5, 3_600_000, 0).state;
  const peek = check(s, "owner", 5, 3_600_000, 0, { count: false });
  assert.equal(peek.ok, false);
  assert.equal(peek.state.owner.n, 5);
  assert.equal(check({}, "owner", 5, 3_600_000, 0, { count: false }).ok, true);
});

test("a peek after 4 of 5 counted hits is still ok", () => {
  let s = {};
  for (let i = 0; i < 4; i++) s = check(s, "owner", 5, 3_600_000, 0).state;
  assert.equal(check(s, "owner", 5, 3_600_000, 0, { count: false }).ok, true);
});

test("buckets are separate and the input isn't changed", () => {
  const s = Object.freeze({ a: Object.freeze({ start: 0, n: 1 }) });
  const r = check(s, "b", 1, 1000, 0);
  assert.equal(r.ok, true);
  assert.deepEqual(s, { a: { start: 0, n: 1 } });
  assert.equal(r.state.a.n, 1);
});

test("ipKey keeps IPv4 and reduces IPv6 to its /64", () => {
  assert.equal(ipKey("1.2.3.4"), "1.2.3.4");
  assert.equal(ipKey("2001:db8::1"), "2001:db8:0:0::/64");
  assert.equal(ipKey("2001:0DB8:0000:0000:abcd::1"), "2001:db8:0:0::/64");
  assert.equal(ipKey("2001:db8:1:2:3:4:5:6"), "2001:db8:1:2::/64");
  assert.equal(ipKey("::1"), "0:0:0:0::/64");
  assert.equal(ipKey("::ffff:1.2.3.4"), "::ffff:1.2.3.4");
  assert.equal(ipKey("1:2:3:4:5:6:7:8:9"), "1:2:3:4:5:6:7:8:9"); // malformed: used as is, no throw
});
