import { test } from "node:test";
import assert from "node:assert/strict";
import { turnstileOk } from "../src/turnstile.js";

function fakeFetch(response) {
  const calls = [];
  const fn = async (url, init) => {
    calls.push({ url, body: init.body });
    if (response instanceof Error) throw response;
    return response;
  };
  fn.calls = calls;
  return fn;
}
const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status });

test("a missing or oversized token fails without calling Turnstile", async () => {
  const f = fakeFetch(json({ success: true }));
  assert.equal(await turnstileOk("s", undefined, "1.2.3.4", f), false);
  assert.equal(await turnstileOk("s", "", "1.2.3.4", f), false);
  assert.equal(await turnstileOk("s", "x".repeat(2049), "1.2.3.4", f), false);
  assert.equal(f.calls.length, 0);
});

test("passes only when Turnstile says success", async () => {
  const f = fakeFetch(json({ success: true }));
  assert.equal(await turnstileOk("secret", "tok", "1.2.3.4", f), true);
  assert.equal(f.calls[0].url, "https://challenges.cloudflare.com/turnstile/v0/siteverify");
  assert.equal(f.calls[0].body.get("secret"), "secret");
  assert.equal(f.calls[0].body.get("response"), "tok");
  assert.equal(f.calls[0].body.get("remoteip"), "1.2.3.4");
  assert.equal(await turnstileOk("secret", "tok", "1.2.3.4", fakeFetch(json({ success: false }))), false);
});

test("errors and bad responses fail closed", async () => {
  assert.equal(await turnstileOk("s", "tok", "1.2.3.4", fakeFetch(json({}, 500))), false);
  assert.equal(await turnstileOk("s", "tok", "1.2.3.4", fakeFetch(new Error("network"))), false);
  assert.equal(await turnstileOk("s", "tok", "1.2.3.4", fakeFetch(new Response("not json"))), false);
});
