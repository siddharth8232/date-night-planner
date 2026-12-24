// The Codex endpoint behind the owner's ChatGPT plan, and its OAuth refresh (spec §8). The request
// shape is the one already proven in the owner's other Codex integration.
export const URLS = {
  codex: "https://chatgpt.com/backend-api/codex/responses",
  auth: "https://auth.openai.com/oauth/token",
};
const ASK_MS = 60_000;
const REFRESH_MS = 20_000; // inside KeeperDO's blockConcurrencyWhile, which allows 30 s

// Weak secrets, test Turnstile keys and the fake Codex only ever count when the Worker serves localhost.
export const isLocal = (env) => /^http:\/\/localhost(:\d+)?$/.test(env.ALLOWED_ORIGIN || "");
// Locally, Catalyst only ever talks to the browser test's fake Codex (worker/e2e), never to OpenAI.
const FAKE = "http://127.0.0.1:8788";

export function codexConfig(env) {
  const local = isLocal(env);
  return {
    url: local ? `${FAKE}/codex` : URLS.codex,
    authUrl: local ? `${FAKE}/token` : URLS.auth,
    model: env.CODEX_MODEL || "gpt-6.2-sol",
    webSearch: env.CODEX_WEB_SEARCH === "on",
  };
}

// A JWT's claims, unchecked: only exp and client_id are read, from tokens we were handed.
export function claims(jwt) {
  try {
    return JSON.parse(atob(String(jwt).split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
  } catch {
    return {};
  }
}

export const expiresAt = (accessToken) => (Number(claims(accessToken).exp) || 0) * 1000;

// One Catalyst turn. Returns the reply's text; throws on an HTTP error, a timeout or a broken stream.
export async function askCodex(login, cfg, instructions, input) {
  const res = await fetch(cfg.url, {
    method: "POST",
    signal: AbortSignal.timeout(ASK_MS),
    headers: {
      Authorization: `Bearer ${login.access_token}`,
      "chatgpt-account-id": login.account_id,
      "Content-Type": "application/json",
      Accept: "text/event-stream",
      "OpenAI-Beta": "responses=experimental",
      originator: "codex_cli_rs",
      "User-Agent": "codex_cli_rs/0.0.0",
    },
    body: JSON.stringify({
      model: cfg.model,
      stream: true,
      store: false,
      instructions,
      input: [{ role: "user", content: [{ type: "input_text", text: input }] }],
      ...(cfg.webSearch ? { tools: [{ type: "web_search" }] } : {}),
    }),
  });
  if (!res.ok || !res.body) throw new Error(`codex ${res.status}${await reason(res)}`);
  return readStream(res.body);
}

// OpenAI's reason for a refused call (its "detail" or error "message"), so lastError says why. Only a short,
// plain sentence is kept: never anything token-like, never other body text.
async function reason(res) {
  const raw = (await res.text().catch(() => "")).slice(0, 4000);
  const said = raw.match(/"(?:detail|message)"\s*:\s*"([^"\\]{1,160})"/)?.[1].replace(/[^\w .,:'()-]/g, "") || "";
  return said && !/[\w-]{24,}/.test(said) ? ` ${said}` : "";
}

// The text of a Responses stream: its output_text deltas, until response.completed. A failed stream,
// or one that ends before it completes, throws.
export async function readStream(body) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let text = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) throw new Error("codex stream ended early");
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop();
    for (const line of lines) {
      if (!line.startsWith("data:")) continue;
      let e;
      try {
        e = JSON.parse(line.slice(5));
      } catch {
        continue; // "[DONE]" or a line we don't use
      }
      if (e.type === "response.output_text.delta") text += e.delta;
      else if (e.type === "response.completed") {
        await reader.cancel();
        return text;
      } else if (e.type === "response.failed" || e.type === "error") throw new Error(`codex ${e.type}`);
    }
  }
}

// Spends the refresh token for a new pair. Throws on failure; err.dead means this login can never
// refresh again (the owner loads a new one).
export async function refreshLogin(login, url) {
  const res = await fetch(url, {
    method: "POST",
    signal: AbortSignal.timeout(REFRESH_MS),
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      grant_type: "refresh_token",
      refresh_token: login.refresh_token,
      client_id: claims(login.access_token).client_id,
    }),
  });
  const raw = await res.text();
  if (!res.ok) {
    const code = (raw.match(/"(?:code|error)"\s*:\s*"([a-z_]{1,40})"/) || [])[1];
    const err = new Error(code ? `refresh ${res.status} ${code}` : `refresh ${res.status}`);
    err.dead = /invalid_refresh_token|refresh_token_reused|refresh_token_expired|invalid_grant/.test(raw);
    throw err;
  }
  let j;
  try { j = JSON.parse(raw); } catch { throw new Error("refresh: not json"); }
  if (typeof j.access_token !== "string") throw new Error("refresh: no access_token");
  return {
    ...login,
    access_token: j.access_token,
    refresh_token: typeof j.refresh_token === "string" ? j.refresh_token : login.refresh_token,
    expiresAt: expiresAt(j.access_token),
  };
}
