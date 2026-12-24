// The night (Plan 5 spec §2): one shared state in the plan, the same on both phones. Either person
// taps; nothing here is a proposal. Pure: no I/O, never changes its input. Also loaded by the page.
import { minutes, nothingPending } from "./rules.js";

const CHANGED = { status: 409, reason: "changed" };

// The night's stops: agreed ones only, in agreed-time order. A pending change doesn't move a stop until
// both say yes.
export function nightStops(plan) {
  return plan.stops
    .filter((s) => s.agreed)
    .map((s) => ({ ...s.agreed, id: s.id }))
    .sort((a, b) => minutes(a.time) - minutes(b.time));
}

const BLANK = { status: "", at: 0, by: "", late: 0, lateAt: 0, lateBy: "" };
export const entryOf = (night, id) => ({ ...BLANK, ...night?.stops[id] });

// The stop you're at: the first that isn't done or skipped. null when there is none.
export function currentStop(plan) {
  return nightStops(plan).find((s) => !entryOf(plan.night, s.id).status) ?? null;
}

// applyNight(plan, role, action, now) → { plan } or { error: { status, reason } }. action comes from
// validate.night, so its type and values are already checked.
export function applyNight(input, role, a, now) {
  const plan = structuredClone(input);
  const night = plan.night ?? null;
  if (a.type === "start") {
    if (night || !nothingPending(plan) || !plan.stops.some((s) => s.agreed)) return { error: CHANGED };
    plan.night = { startedAt: now, startedBy: role, endedAt: 0, stops: {}, scores: { host: {}, guest: {} } };
    return { plan };
  }
  if (!night) return { error: CHANGED };
  if (a.type === "reset") {
    plan.night = null;
    return { plan };
  }
  if (night.endedAt) return { error: CHANGED };
  if (a.type === "end") {
    night.endedAt = now;
    return { plan };
  }
  const stop = plan.stops.find((s) => s.id === a.stopId && s.agreed);
  if (!stop) return { error: CHANGED };
  const e = entryOf(night, stop.id);
  if (a.type === "undo") {
    if (!e.status) return { error: CHANGED };
    night.stops[stop.id] = { ...e, status: "", at: now, by: role };
  } else if (a.type === "rate") {
    if (e.status !== "done" || !stop.agreed.rate) return { error: CHANGED };
    night.scores[role][stop.id] = a.score; // a new tap replaces it
  } else if (e.status) {
    return { error: CHANGED }; // done, skip and late are for a stop still to come
  } else if (a.type === "late") {
    night.stops[stop.id] = { ...e, late: a.minutes, lateAt: now, lateBy: role };
  } else {
    night.stops[stop.id] = { ...e, status: a.type === "done" ? "done" : "skipped", at: now, by: role };
  }
  return { plan };
}

// What one person is sent of the night: until it ends, only their own scores, and which stops the
// other person has scored. After the end, both.
export function nightFor(night, role) {
  if (!night || night.endedAt) return night ?? null;
  const other = role === "host" ? "guest" : "host";
  return { ...night, scores: { [role]: night.scores[role] }, othersRated: Object.keys(night.scores[other]) };
}
