// Proposal rules (spec §5): a change needs a yes from every person who didn't propose it.
// Pure: no I/O, never changes its input. Also loaded by the page (Plan 2) for sorting and counts.
export const MAX_STOPS = 30;
const CHANGED = { status: 409, reason: "changed" };
const fail = (status, reason) => ({ error: { status, reason } });

export function needsFor(by) {
  if (by === "catalyst") return ["host", "guest"];
  return [by === "host" ? "guest" : "host"];
}

function makeProposal(by, kind, data, ctx) {
  return { id: ctx.newId(), by, kind, data, needs: needsFor(by), approvals: [], at: ctx.now, unverified: false };
}

// stop === null means the plan's details.
function kindError(stop, kind) {
  if (stop === null) return kind === "edit" ? null : fail(400, "kind");
  if (stop.agreed === null) return kind === "add" ? null : fail(400, "kind");
  return kind === "edit" || kind === "remove" ? null : fail(400, "kind");
}

// Where a pending proposal lives: the details (index -1) or a stop.
function locate(plan, proposalId) {
  if (!proposalId) return null;
  if (plan.detailsPending?.id === proposalId) return { slot: plan, key: "detailsPending", index: -1 };
  const index = plan.stops.findIndex((s) => s.pending?.id === proposalId);
  return index === -1 ? null : { slot: plan.stops[index], key: "pending", index };
}

function clear(plan, at) {
  if (at.index !== -1 && at.slot.agreed === null) plan.stops.splice(at.index, 1);
  else at.slot[at.key] = null;
}

function commit(plan, at) {
  const p = at.slot[at.key];
  if (at.index === -1) {
    plan.details = { ...plan.details, ...p.data };
    plan.detailsPending = null;
  } else if (p.kind === "remove") {
    plan.stops.splice(at.index, 1);
  } else {
    at.slot.agreed = p.data;
    at.slot.pending = null;
  }
}

function propose(plan, role, a, ctx) {
  if (a.target === "new") {
    if (a.kind !== "add") return fail(400, "kind");
    if (plan.stops.length >= MAX_STOPS) return fail(400, "stops");
    plan.stops.push({ id: ctx.newId(), agreed: null, pending: makeProposal(role, "add", a.data, ctx) });
    return { plan };
  }
  const isDetails = a.target === "details";
  const slot = isDetails ? plan : plan.stops.find((s) => s.id === a.target);
  if (!slot) return { error: CHANGED };
  const bad = kindError(isDetails ? null : slot, a.kind);
  if (bad) return bad;
  const key = isDetails ? "detailsPending" : "pending";
  const current = slot[key];
  // One pending change per stop. A person replaces their own; anyone else uses "change". Catalyst never replaces.
  if (current && (role === "catalyst" || current.by !== role)) return { error: CHANGED };
  slot[key] = makeProposal(role, a.kind, a.data, ctx);
  return { plan };
}

// apply(plan, role, action, { now, newId }) → { plan } or { error: { status, reason } }
export function apply(input, role, action, ctx) {
  const plan = structuredClone(input);
  if (action.type === "propose") return propose(plan, role, action, ctx);
  const at = locate(plan, action.proposalId);
  if (!at) return { error: CHANGED };
  const p = at.slot[at.key];
  if (action.type === "undo") {
    if (role === "catalyst" || p.by !== role) return fail(403, "not yours");
    clear(plan, at);
    return { plan };
  }
  if (!p.needs.includes(role)) return fail(403, "not yours");
  if (action.type === "approve") {
    if (p.approvals.includes(role)) return { error: CHANGED };
    p.approvals.push(role);
    if (p.needs.every((r) => p.approvals.includes(r))) commit(plan, at);
    return { plan };
  }
  if (action.type === "decline") {
    clear(plan, at);
    return { plan };
  }
  if (action.type === "change") {
    const onDetails = at.index === -1;
    if (onDetails ? action.target !== "details" : action.target !== at.slot.id) return { error: CHANGED };
    const bad = kindError(onDetails ? null : at.slot, action.kind);
    if (bad) return bad;
    at.slot[at.key] = makeProposal(role, action.kind, action.data, ctx);
    return { plan };
  }
  return fail(400, "type");
}

export function waitingFor(plan, role) {
  return [plan.detailsPending, ...plan.stops.map((s) => s.pending)]
    .filter((p) => p && p.needs.includes(role) && !p.approvals.includes(role)).length;
}

export function nothingPending(plan) {
  return !plan.detailsPending && plan.stops.every((s) => !s.pending);
}

export function shownTime(stop) {
  const p = stop.pending;
  return p && p.kind !== "remove" ? p.data.time : stop.agreed.time;
}

export function minutes(time) {
  const [h, m] = time.split(":").map(Number);
  return (h < 5 ? h + 24 : h) * 60 + m; // before 05:00 counts as after midnight
}

export function sortStops(stops) {
  return [...stops].sort((a, b) => minutes(shownTime(a)) - minutes(shownTime(b)));
}
