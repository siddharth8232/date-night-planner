import { PlanDO } from "./plan.js";
import { RateDO } from "./rate.js";
import { KeeperDO, keeperOf } from "./keeper.js";
import { isLocal } from "./codex.js";
import { signSession, verifySession, sameSecret, randomId } from "./session.js";
import { turnstileOk } from "./turnstile.js";
import { ipKey } from "./limits.js";
import { storedPhone, phoneKey } from "./phone.js";
import * as v from "./validate.js";

export { PlanDO, RateDO, KeeperDO };

const MAX_BODY = 32 * 1024;
const PLAN_ID = /^[A-Za-z0-9_-]{22}$/;
const LIMITS = { all: [120, 60_000], login: [10, 600_000], owner: [5, 3_600_000] };
const TOO_BIG = Symbol("too big");
const BAD_JSON = Symbol("bad json");

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const ip = req.headers.get("CF-Connecting-IP") || "0.0.0.0";
    const net = ipKey(ip);
    const log = {
      id: crypto.randomUUID(),
      t: new Date().toISOString(),
      m: req.method,
      route: url.pathname.replace(/^\/api\/plans\/[^/]+/, "/api/plans/:id"),
      plan: (url.pathname.split("/")[3] || "").slice(0, 6),
      ip,
      net,
      country: req.cf?.country || "",
      ua: (req.headers.get("User-Agent") || "").slice(0, 120),
    };
    // Spec §6 step 1: one line before anything runs. Never bodies, phone numbers, tokens or keys.
    console.log(JSON.stringify({ at: "start", ...log }));
    let res;
    try {
      res = await handle(req, env, url, ip, net, log);
    } catch (e) {
      log.err = String(e?.message || e).slice(0, 200);
      res = reply(env, 500, { error: "server" });
    }
    console.log(JSON.stringify({ at: "end", id: log.id, status: res.status, role: log.role || "", err: log.err || "" }));
    return res;
  },
};

async function handle(req, env, url, ip, net, log) {
  // Step 2: IP block.
  const blocked = (env.BLOCKED_IPS || "").split(",").map((s) => s.trim()).filter(Boolean);
  if (blocked.includes(ip) || blocked.includes(net)) return reply(env, 403, { error: "blocked" });

  // Step 3: per-IP rate limit on every request but CORS preflights. A preflight gets a fixed 204 with no
  // data, and the browser sends one each time a poll's ?since= changes, so counting them would halve the
  // budget two people on one Wi-Fi share.
  const rate = env.RATE.get(env.RATE.idFromName(net));
  if (req.method !== "OPTIONS") {
    const all = await rate.hit("all", ...LIMITS.all);
    if (!all.ok) return tooMany(env, all.retryAfter);
  }

  // Step 4: exact Origin. Missing, different, or no allow-list configured → 403.
  if (!env.ALLOWED_ORIGIN || req.headers.get("Origin") !== env.ALLOWED_ORIGIN) {
    return reply(env, 403, { error: "origin" });
  }
  if (req.method === "OPTIONS") {
    return reply(env, 204, undefined, {
      "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
      "Access-Control-Allow-Headers": "Authorization, Content-Type",
      "Access-Control-Max-Age": "86400",
    });
  }
  // Weak or example secrets and test Turnstile keys never run outside localhost.
  const local = isLocal(env);
  const weak = (s) => !s || s.length < 32 || (!local && s.includes("change-me"));
  if (weak(env.OWNER_KEY) || weak(env.SESSION_SECRET) || !env.TURNSTILE_SECRET ||
      (!local && /^[123]x0{20,}/.test(env.TURNSTILE_SECRET))) {
    return reply(env, 500, { error: "not configured" });
  }

  // Step 5: body size and JSON. Field checks happen in the handlers (validate.js).
  const body = await readBody(req);
  if (body === TOO_BIG) return reply(env, 413, { error: "too big" });
  if (body === BAD_JSON) return reply(env, 400, { error: "json" });

  // Step 6: auth, then the handler.
  const parts = url.pathname.split("/").filter(Boolean); // ["api", "plans", <id>, <sub>] or ["api", "admin", "codex", <sub>]
  const now = Date.now();
  try {
    if (parts[0] === "api" && parts[1] === "admin" && parts[2] === "codex" && parts.length <= 4) {
      return await admin(req, env, body, rate, parts[3] || "", log);
    }
    if (parts[0] !== "api" || parts[1] !== "plans" || parts.length > 4) return reply(env, 404, { error: "not found" });
    if (parts.length === 2) {
      return req.method === "POST" ? await createPlan(req, env, body, rate, now, log) : reply(env, 404, { error: "not found" });
    }
    const planId = parts[2];
    if (!PLAN_ID.test(planId)) return reply(env, 404, { error: "no plan" });
    const plan = env.PLAN.get(env.PLAN.idFromName(planId));
    const sub = parts[3] || "";
    if (sub === "login" && req.method === "POST") return await login(env, body, plan, planId, rate, ip, now, log);
    if (sub === "" && req.method === "DELETE") return await deletePlan(req, env, plan, planId, rate, now, log);

    const role = await verifySession(env.SESSION_SECRET, bearer(req), planId, now);
    if (!role) return reply(env, 401, { error: "login" });
    log.role = role;
    if (sub === "" && req.method === "GET") {
      const r = await plan.view(role, since(url));
      if (r.plan) r.ai = (await keeperOf(env).status()).loaded; // no Codex login: the page hides Catalyst
      return out(env, r);
    }
    if (sub === "actions" && req.method === "POST") return out(env, await plan.act(role, v.action(body), now));
    if (sub === "messages" && req.method === "POST") return out(env, await plan.post(role, v.message(body), now));
    if (sub === "catalyst" && req.method === "POST") return out(env, await plan.pause(v.pauseMinutes(body.pauseMinutes), now));
    if (sub === "night" && req.method === "POST") return out(env, await plan.night(role, v.night(body), now));
    if (sub === "me" && req.method === "POST") return out(env, await plan.setMe(role, v.mapsShareUrl(body.mapsShareUrl)));
    return reply(env, 404, { error: "not found" });
  } catch (e) {
    if (e instanceof v.Bad) return reply(env, 400, { error: "invalid", field: e.field });
    throw e;
  }
}

async function createPlan(req, env, body, rate, now, log) {
  const owner = await ownerOk(req, env, rate);
  if (owner.status === 429) return tooMany(env, owner.retryAfter);
  if (!owner.ok) return reply(env, 401, { error: "owner" });
  log.role = "owner";
  const people = {};
  for (const role of ["host", "guest"]) {
    const p = body[role] || {};
    const phone = storedPhone(p.phone);
    if (!phone) throw new v.Bad(`${role}.phone`);
    people[role] = { name: v.personName(p.name, `${role}.name`), phone, mapsShareUrl: "" };
  }
  if (phoneKey(people.host.phone) === phoneKey(people.guest.phone)) throw new v.Bad("guest.phone");
  const id = randomId(16);
  const keys = { host: randomId(16), guest: randomId(16) };
  const plan = {
    id,
    version: 1,
    createdAt: now,
    details: v.details(body.details),
    detailsPending: null,
    people,
    stops: [],
    messages: [],
    night: null,
    catalyst: { pausedUntil: 0, day: "", checks: 0, asks: { host: 0, guest: 0 }, busy: false, recheck: false, cue: "" },
    keys,
    logins: { failures: [] },
  };
  const created = await env.PLAN.get(env.PLAN.idFromName(id)).create(plan);
  if (created.status) return reply(env, 500, { error: "id clash" });
  return reply(env, 200, { planId: id, session: await signSession(env.SESSION_SECRET, id, "host", now), keys });
}

// The Codex login (spec §8), owner only: PUT loads it, GET shows its state (never the tokens), and
// POST .../refresh refreshes it now, so the owner can check a refresh works (spike S3).
async function admin(req, env, body, rate, sub, log) {
  const owner = await ownerOk(req, env, rate);
  if (owner.status === 429) return tooMany(env, owner.retryAfter);
  if (!owner.ok) return reply(env, 401, { error: "owner" });
  log.role = "owner";
  const keeper = keeperOf(env);
  if (sub === "" && req.method === "PUT") {
    await keeper.seed(v.codexLogin(body));
    return reply(env, 204);
  }
  if (sub === "" && req.method === "GET") return reply(env, 200, await keeper.status());
  if (sub === "refresh" && req.method === "POST") {
    await keeper.token(true);
    return reply(env, 200, await keeper.status());
  }
  return reply(env, 404, { error: "not found" });
}

async function login(env, body, plan, planId, rate, ip, now, log) {
  const limit = await rate.hit("login", ...LIMITS.login);
  if (!limit.ok) return tooMany(env, limit.retryAfter);
  if (!(await turnstileOk(env.TURNSTILE_SECRET, body.turnstileToken, ip))) {
    return reply(env, 400, { error: "turnstile" });
  }
  const phone = typeof body.phone === "string" ? body.phone.slice(0, 40) : "";
  const key = typeof body.key === "string" ? body.key.slice(0, 40) : "";
  const r = await plan.login(phone, key, now);
  if (r.status === 429) return tooMany(env, r.retryAfter);
  if (r.status) return reply(env, r.status, { error: r.status === 404 ? "no plan" : "login" });
  log.role = r.role;
  return reply(env, 200, { session: await signSession(env.SESSION_SECRET, planId, r.role, now), role: r.role });
}

async function deletePlan(req, env, plan, planId, rate, now, log) {
  const role = await verifySession(env.SESSION_SECRET, bearer(req), planId, now);
  let allowed = role === "host";
  if (allowed) log.role = "host";
  else if (ownerKey(req)) {
    const owner = await ownerOk(req, env, rate);
    if (owner.status === 429) return tooMany(env, owner.retryAfter);
    allowed = Boolean(owner.ok);
    if (allowed) log.role = "owner";
  }
  if (!allowed) return role ? reply(env, 403, { error: "host only" }) : reply(env, 401, { error: "login" });
  const r = await plan.destroy();
  return r.status ? reply(env, r.status, { error: "no plan" }) : reply(env, 204);
}

// 5 wrong owner keys per IP per hour, then 429 even for the right key. One counter call per attempt, so parallel tries can't slip past the limit.
async function ownerOk(req, env, rate) {
  if (await sameSecret(ownerKey(req), env.OWNER_KEY)) {
    const peek = await rate.hit("owner", ...LIMITS.owner, false);
    return peek.ok ? { ok: true } : { status: 429, retryAfter: peek.retryAfter };
  }
  const hit = await rate.hit("owner", ...LIMITS.owner, true);
  return hit.ok ? { status: 401 } : { status: 429, retryAfter: hit.retryAfter };
}

async function readBody(req) {
  if (Number(req.headers.get("Content-Length") || 0) > MAX_BODY) return TOO_BIG;
  if (!req.body) return {};
  const reader = req.body.getReader();
  const chunks = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BODY) {
      await reader.cancel();
      return TOO_BIG;
    }
    chunks.push(value);
  }
  const raw = await new Blob(chunks).text();
  if (!raw) return {};
  try {
    const j = JSON.parse(raw);
    return j && typeof j === "object" && !Array.isArray(j) ? j : BAD_JSON;
  } catch {
    return BAD_JSON;
  }
}

function header(req, prefix) {
  const h = req.headers.get("Authorization") || "";
  return h.startsWith(prefix) ? h.slice(prefix.length) : "";
}
const bearer = (req) => header(req, "Bearer ");
const ownerKey = (req) => header(req, "Owner ");

function since(url) {
  const n = Number(url.searchParams.get("since"));
  return Number.isInteger(n) ? n : -1;
}

// Maps a Durable Object result to a response: { status, reason?, retryAfter? } is an error.
function out(env, r) {
  if (r.status === 204) return reply(env, 204);
  if (r.status === 429) return tooMany(env, r.retryAfter);
  if (r.status) return reply(env, r.status, { error: r.reason || (r.status === 404 ? "no plan" : String(r.status)) });
  return reply(env, 200, r);
}

function tooMany(env, seconds) {
  return reply(env, 429, { error: "slow down", retryAfter: seconds }, {
    "Retry-After": String(seconds),
    "Access-Control-Expose-Headers": "Retry-After",
  });
}

function reply(env, status, body, extra = {}) {
  const headers = { Vary: "Origin", ...extra };
  if (env.ALLOWED_ORIGIN) headers["Access-Control-Allow-Origin"] = env.ALLOWED_ORIGIN;
  if (body === undefined) return new Response(null, { status, headers });
  headers["Content-Type"] = "application/json";
  return new Response(JSON.stringify(body), { status, headers });
}
