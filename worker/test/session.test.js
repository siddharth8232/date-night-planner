import { test } from "node:test";
import assert from "node:assert/strict";
import { signSession, verifySession, sameSecret, sameKey, randomId, b64u, SESSION_MS } from "../src/session.js";

const S = "test-secret-0123456789abcdef";
const PLAN = "AAAAAAAAAAAAAAAAAAAAAA";
const now = 1_800_000_000_000;

test("a signed session verifies for its plan and role", async () => {
  const t = await signSession(S, PLAN, "guest", now);
  assert.equal(await verifySession(S, t, PLAN, now + 1000), "guest");
});

test("a session for another plan, or signed with another secret, is rejected", async () => {
  const t = await signSession(S, PLAN, "host", now);
  assert.equal(await verifySession(S, t, "BBBBBBBBBBBBBBBBBBBBBB", now), null);
  assert.equal(await verifySession("other-secret-0123456789", t, PLAN, now), null);
});

test("editing the role inside the token breaks it", async () => {
  const t = await signSession(S, PLAN, "guest", now);
  const [payload, sig] = t.split(".");
  const edited = atob(payload.replace(/-/g, "+").replace(/_/g, "/")).replace(".guest.", ".host.");
  const forged = `${b64u(new TextEncoder().encode(edited))}.${sig}`;
  assert.equal(await verifySession(S, forged, PLAN, now), null);
});

test("an expired session is rejected", async () => {
  const t = await signSession(S, PLAN, "host", now);
  assert.equal(await verifySession(S, t, PLAN, now + SESSION_MS + 1), null);
});

test("a payload with extra parts can't smuggle in another role", async () => {
  const t = await signSession(S, "X.host.99999999999999", "guest", now);
  assert.equal(await verifySession(S, t, "X", now), null);
});

test("garbage is rejected without throwing", async () => {
  for (const t of [undefined, "", "abc", "a.b.c", "!!!.???"]) {
    assert.equal(await verifySession(S, t, PLAN, now), null);
  }
});

test("sameSecret compares, and never matches an empty secret", async () => {
  assert.equal(await sameSecret("k".repeat(44), "k".repeat(44)), true);
  assert.equal(await sameSecret("k".repeat(44), "j".repeat(44)), false);
  assert.equal(await sameSecret("", ""), false);
  assert.equal(await sameSecret(undefined, undefined), false);
});

test("randomId(16) is 22 URL-safe characters", () => {
  const id = randomId(16);
  assert.match(id, /^[A-Za-z0-9_-]{22}$/);
  assert.notEqual(randomId(16), id);
});

test("sameKey compares two keys, and never matches empty or non-string input", () => {
  assert.equal(sameKey("k".repeat(22), "k".repeat(22)), true);
  assert.equal(sameKey("k".repeat(22), "k".repeat(21) + "j"), false);
  assert.equal(sameKey("k".repeat(22), "k".repeat(21)), false);
  assert.equal(sameKey("", ""), false);
  assert.equal(sameKey(undefined, undefined), false);
  assert.equal(sameKey(123, 123), false);
});
