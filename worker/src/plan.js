import { DurableObject } from "cloudflare:workers";
import { apply } from "./rules.js";
import { addMessage } from "./messages.js";
import { samePhone } from "./phone.js";
import { lockedFor, recentFailures } from "./lockout.js";
import { randomId, sameKey } from "./session.js";
import { BUSY_MS, DELAY_MS, INSTRUCTIONS, SAY, admit, buildInput, nightCue, parseReply, unverified } from "./catalyst.js";
import { askCodex, codexConfig } from "./codex.js";
import { keeperOf } from "./keeper.js";
import { applyNight, nightFor } from "./night.js";

// One object per plan (spec §2, §4). Each method only awaits storage, so Cloudflare runs it as one
// uninterrupted step: two people saving at once can't interleave.
export class PlanDO extends DurableObject {
  async load() {
    return (await this.ctx.storage.get("plan")) ?? null;
  }

  async save(plan) {
    await this.ctx.storage.put("plan", plan);
  }

  async create(plan) {
    if (await this.load()) return { status: 409 };
    await this.save(plan);
    return { ok: true };
  }

  async login(phone, key, now) {
    const plan = await this.load();
    if (!plan) return { status: 404 }; // unknown plan: write nothing
    const wait = lockedFor(plan.logins.failures, now);
    if (wait) return { status: 429, retryAfter: wait };
    // Each person's link carries their own key: a key signs in only its own person.
    const role = ["host", "guest"].find((r) => sameKey(key, plan.keys[r]));
    if (role && samePhone(phone, plan.people[role].phone)) return { role };
    plan.logins.failures = [...recentFailures(plan.logins.failures, now), now];
    await this.save(plan);
    return { status: 401 };
  }

  async view(role, since) {
    const plan = await this.load();
    if (!plan) return { status: 404 };
    if (since === plan.version) return { status: 204 };
    const { logins, keys, ...shared } = plan;
    shared.night = nightFor(plan.night, role); // before the end, never the other person's scores
    return { version: plan.version, plan: shared, me: role };
  }

  async act(role, action, now) {
    const plan = await this.load();
    if (!plan) return { status: 404 };
    const r = apply(plan, role, action, { now, newId: () => randomId(8) });
    if (r.error) return r.error;
    r.plan.version += 1;
    await this.save(r.plan);
    await this.wake(r.plan, now);
    return { version: r.plan.version };
  }

  // A tap on the night (Plan 5 spec §2). Late and Skip wake Catalyst with the reason; the rest don't.
  async night(role, action, now) {
    const plan = await this.load();
    if (!plan) return { status: 404 };
    const r = applyNight(plan, role, action, now);
    if (r.error) return r.error;
    r.plan.version += 1;
    const cue = nightCue(r.plan, role, action);
    if (cue) r.plan.catalyst.cue = cue; // a later cue before the check runs replaces it
    await this.save(r.plan);
    if (cue) await this.wake(r.plan, now);
    return { version: r.plan.version };
  }

  async post(role, msg, now) {
    const plan = await this.load();
    if (!plan) return { status: 404 };
    if (addMessage(plan, role, msg, { now, newId: () => randomId(8) })) {
      if (msg.ask) plan.catalyst.ask = role;
      await this.save(plan);
      await this.wake(plan, now);
    }
    return { version: plan.version };
  }

  // Pause (or resume, with 0) Catalyst's own checks, for both people. Asks still work (spec §8).
  async pause(minutes, now) {
    const plan = await this.load();
    if (!plan) return { status: 404 };
    plan.catalyst.pausedUntil = minutes ? now + minutes * 60_000 : 0;
    plan.version += 1;
    await this.save(plan);
    return { version: plan.version };
  }

  // Spec §8 triggers: an ask runs straight away; anything else waits 8 s, and each new trigger pushes it
  // back, so a burst becomes one check. Catalyst's own messages and proposals never come through here.
  async wake(plan, now) {
    await this.ctx.storage.setAlarm(plan.catalyst.ask ? now : now + DELAY_MS);
  }

  // One Catalyst check. Codex can take a minute and people keep chatting meanwhile, so the plan is
  // loaded again before the reply is applied. Never throws: an alarm that throws is retried.
  async alarm() {
    const now = Date.now();
    const login = await keeperOf(this.env).token();
    let plan = await this.load();
    if (!plan || (!login && !plan.catalyst.ask && !plan.catalyst.asking)) return; // no Catalyst on this Worker: nothing to check
    const gate = admit(plan.catalyst, now);
    plan.catalyst = gate.catalyst;
    // A night tap's reason is used once, by this check. A busy check leaves it for the recheck.
    const cue = gate.catalyst.recheck ? "" : plan.catalyst.cue || "";
    if (!gate.catalyst.recheck) plan.catalyst.cue = "";
    if (gate.notice) say(plan, "system", gate.notice, now);
    if (gate.ask) plan.version += 1; // both pages show "thinking…"
    await this.save(plan);
    if (!gate.run) {
      // Busy: come back when the running check is due to finish. If it does finish first, its own setAlarm(now) wins.
      if (gate.catalyst.recheck) await this.ctx.storage.setAlarm(gate.catalyst.busy + BUSY_MS);
      return;
    }

    const cfg = codexConfig(this.env);
    let r;
    try {
      if (!login) throw new Error("no login");
      r = { reply: parseReply(await askCodex(login, cfg, INSTRUCTIONS, buildInput(plan, gate.ask, now, cue)), plan) };
    } catch (e) {
      r = { error: String(e?.message || e).slice(0, 200) };
    }

    plan = await this.load();
    if (!plan) return; // deleted meanwhile
    const at = Date.now(); // after the Codex call, so Catalyst's posts come after what people sent meanwhile
    if (r.error) {
      if (gate.ask) say(plan, "system", SAY.unavailable, at, { fallback: true });
    } else if (!r.reply) {
      if (gate.ask) say(plan, "catalyst", SAY.confused, at);
    } else {
      const ids = [];
      for (const a of r.reply.proposals) {
        const done = apply(plan, "catalyst", a, { now: at, newId: () => randomId(8) });
        if (done.error) continue; // someone got to that stop first, or the plan is full
        const p = pendingAt(done.plan, a.target);
        if (!cfg.webSearch && unverified(plan, a)) p.unverified = true;
        ids.push(p.id);
        plan = done.plan;
      }
      if (r.reply.speak || ids.length) say(plan, "catalyst", r.reply.reply || SAY.suggestion, at, { proposalIds: ids });
      else if (gate.ask) say(plan, "catalyst", SAY.confused, at); // an ask always gets an answer
    }
    Object.assign(plan.catalyst, { busy: 0, asking: "", lastError: r.error || "" });
    if (gate.ask) plan.version += 1; // "thinking…" goes away even if nothing was said
    await this.save(plan);
    if (plan.catalyst.recheck) await this.ctx.storage.setAlarm(Date.now()); // something happened meanwhile
  }

  async setMe(role, mapsShareUrl) {
    const plan = await this.load();
    if (!plan) return { status: 404 };
    plan.people[role].mapsShareUrl = mapsShareUrl;
    plan.version += 1;
    await this.save(plan);
    return { version: plan.version };
  }

  async destroy() {
    if (!(await this.load())) return { status: 404 };
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
    return { ok: true };
  }
}

// A message from Catalyst or the system. Its clientId is random: only people's retries need matching.
function say(plan, by, text, now, extra) {
  addMessage(plan, by, { text, clientId: randomId(8) }, { now, newId: () => randomId(8) }, extra);
}

// The proposal a propose action just made.
function pendingAt(plan, target) {
  if (target === "details") return plan.detailsPending;
  return (target === "new" ? plan.stops.at(-1) : plan.stops.find((s) => s.id === target)).pending;
}
