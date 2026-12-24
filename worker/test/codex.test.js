import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { URLS, askCodex, claims, codexConfig, expiresAt, readStream, refreshLogin } from "../src/codex.js";

const realFetch = globalThis.fetch;
afterEach(() => (globalThis.fetch = realFetch));
const jwt = (payload) => `h.${Buffer.from(JSON.stringify(payload)).toString("base64url")}.s`;
const sse = (events, split = 7) => {
  const bytes = new TextEncoder().encode(events.map((e) => (typeof e === "string" ? e : `event: x\ndata: ${JSON.stringify(e)}\n\n`)).join(""));
  return new ReadableStream({
    start(c) {
      for (let i = 0; i < bytes.length; i += split) c.enqueue(bytes.slice(i, i + split)); // lines cut mid-way
      c.close();
    },
  });
};
const delta = (d) => ({ type: "response.output_text.delta", delta: d });

test("the stream's text deltas are joined until response.completed, even when lines arrive in pieces", async () => {
  const body = sse([{ type: "response.created" }, delta('{"speak":'), delta(" true}"), "data: [DONE]\n\n", { type: "response.completed" }, delta("ignored")]);
  assert.equal(await readStream(body), '{"speak": true}');
});

test("a failed stream, an error event, or one that ends early throws", async () => {
  await assert.rejects(readStream(sse([delta("a"), { type: "response.failed" }])), /response.failed/);
  await assert.rejects(readStream(sse([{ type: "error", message: "quota" }])), /codex error/);
  await assert.rejects(readStream(sse([delta("half")])), /ended early/);
});

test("askCodex sends the proven request shape, and web search only when it's on", async () => {
  let seen;
  globalThis.fetch = async (url, init) => {
    seen = { url, init, body: JSON.parse(init.body) };
    return new Response(sse([delta("ok"), { type: "response.completed" }]), { status: 200 });
  };
  const cfg = { url: "https://codex.example/r", model: "gpt-6.2-sol", webSearch: false };
  assert.equal(await askCodex({ access_token: "AT", account_id: "acc" }, cfg, "be kind", "{}"), "ok");
  assert.equal(seen.url, "https://codex.example/r");
  assert.equal(seen.init.headers.Authorization, "Bearer AT");
  assert.equal(seen.init.headers["chatgpt-account-id"], "acc");
  assert.deepEqual(seen.body, { model: "gpt-6.2-sol", stream: true, store: false, instructions: "be kind", input: [{ role: "user", content: [{ type: "input_text", text: "{}" }] }] });
  await askCodex({ access_token: "AT", account_id: "acc" }, { ...cfg, webSearch: true }, "i", "{}");
  assert.deepEqual(seen.body.tools, [{ type: "web_search" }]);
});

test("askCodex throws on an HTTP error", async () => {
  globalThis.fetch = async () => new Response("nope", { status: 401 });
  await assert.rejects(askCodex({ access_token: "AT", account_id: "a" }, { url: "https://x/", model: "m" }, "i", "{}"), /codex 401/);
});

test("a Codex error keeps OpenAI's short reason, never anything token-like", async () => {
  const fail = (body) => {
    globalThis.fetch = async () => new Response(body, { status: 400 });
    return askCodex({ access_token: "AT", account_id: "a" }, { url: "https://x/", model: "m" }, "i", "{}").catch((e) => e.message);
  };
  assert.equal(await fail(`{"detail":"The 'gpt-9' model is not supported when using Codex with a ChatGPT account."}`),
    "codex 400 The 'gpt-9' model is not supported when using Codex with a ChatGPT account.");
  assert.equal(await fail('{"error":{"message":"Unsupported parameter: store","type":"invalid_request_error"}}'), "codex 400 Unsupported parameter: store");
  assert.equal(await fail('{"detail":"bad token eyJhbGciOiJIUzI1NiJ9abcdefghij"}'), "codex 400");
  assert.equal(await fail("<html>nope</html>"), "codex 400");
});

test("claims and expiresAt read the JWT; a broken token reads as expired", () => {
  const t = jwt({ exp: 1800000000, client_id: "app_123" });
  assert.equal(claims(t).client_id, "app_123");
  assert.equal(expiresAt(t), 1800000000 * 1000);
  assert.deepEqual(claims("not-a-jwt"), {});
  assert.equal(expiresAt("x.y.z"), 0);
});

test("a refresh sends the refresh token and the JWT's client_id, and returns the rotated pair", async () => {
  let sent;
  const next = jwt({ exp: 1800000600, client_id: "app_123" });
  globalThis.fetch = async (url, init) => {
    sent = { url, body: JSON.parse(init.body) };
    return Response.json({ access_token: next, refresh_token: "rt_2", id_token: "ignored" });
  };
  const login = { access_token: jwt({ exp: 1, client_id: "app_123" }), refresh_token: "rt_1", account_id: "acc", lastError: "x" };
  const r = await refreshLogin(login, "https://auth.example/token");
  assert.deepEqual(sent, { url: "https://auth.example/token", body: { grant_type: "refresh_token", refresh_token: "rt_1", client_id: "app_123" } });
  assert.deepEqual(r, { ...login, access_token: next, refresh_token: "rt_2", expiresAt: 1800000600 * 1000 });
});

test("a refused refresh token marks the login dead, and the message carries the OAuth code; a server error doesn't", async () => {
  const login = { access_token: jwt({ client_id: "c" }), refresh_token: "rt", account_id: "a" };
  for (const code of ["refresh_token_reused", "invalid_refresh_token", "invalid_grant"]) {
    globalThis.fetch = async () => Response.json({ error: { code } }, { status: 401 });
    await assert.rejects(refreshLogin(login, "https://a/"), (e) => e.dead === true && e.message === `refresh 401 ${code}`);
  }
  globalThis.fetch = async () => Response.json({ error: "invalid_grant" }, { status: 400 });
  await assert.rejects(refreshLogin(login, "https://a/"), (e) => e.dead === true && e.message === "refresh 400 invalid_grant");
  globalThis.fetch = async () => new Response("busy", { status: 503 });
  await assert.rejects(refreshLogin(login, "https://a/"), (e) => e.dead === false);
});

test("a failed refresh with no safe-looking code says only the status, never body text", async () => {
  const login = { access_token: jwt({ client_id: "c" }), refresh_token: "rt", account_id: "a" };
  const bodies = ["", "<html>oops</html>", '{"error":"eyJhbGciOi.secret"}', `{"error":"${"a".repeat(41)}"}`, '{"error":"Has Caps"}'];
  for (const body of bodies) {
    globalThis.fetch = async () => new Response(body, { status: 500 });
    await assert.rejects(refreshLogin(login, "https://a/"), (e) => e.message === "refresh 500" && e.dead === false);
  }
});

test("a 200 that isn't JSON fails as 'refresh: not json', whatever the body held", async () => {
  const login = { access_token: jwt({ client_id: "c" }), refresh_token: "rt", account_id: "a" };
  globalThis.fetch = async () => new Response("eyJhbGciOi.secret not json", { status: 200 });
  await assert.rejects(refreshLogin(login, "https://a/"), (e) => e.message === "refresh: not json" && !e.message.includes("eyJhbGciOi.secret"));
});

test("locally Catalyst only talks to the fake Codex; deployed, only to OpenAI", () => {
  assert.deepEqual(codexConfig({ ALLOWED_ORIGIN: "http://localhost:8000" }),
    { url: "http://127.0.0.1:8788/codex", authUrl: "http://127.0.0.1:8788/token", model: "gpt-6.2-sol", webSearch: false });
  const live = codexConfig({ ALLOWED_ORIGIN: "https://siddharth8232.github.io", CODEX_WEB_SEARCH: "on", CODEX_MODEL: "m2" });
  assert.deepEqual(live, { url: URLS.codex, authUrl: URLS.auth, model: "m2", webSearch: true });
  assert.equal(codexConfig({ ALLOWED_ORIGIN: "https://localhost.evil.example" }).url, URLS.codex);
});
