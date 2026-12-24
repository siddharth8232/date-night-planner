// Field checks (spec §4 limits, §6 step 5). Each function returns a clean value or throws Bad(field).
export class Bad extends Error {
  constructor(field) {
    super(`bad ${field}`);
    this.field = field;
  }
}

const CONTROL = /[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g;
const CONTROL_EXCEPT_NEWLINE = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const CLIENT_ID = /^[A-Za-z0-9_-]{8,40}$/;
const ID = /^[A-Za-z0-9_-]{1,40}$/;
const isId = (x) => typeof x === "string" && ID.test(x);
const KINDS = ["add", "edit", "remove"];
const MAPS_SHARE_PREFIXES = ["https://maps.app.goo.gl/", "https://www.google.com/maps/"];
export const ACTION_TYPES = ["propose", "approve", "change", "decline", "undo"];

export function text(value, field, max, { required = false, newlines = false } = {}) {
  if (value === undefined || value === null) value = "";
  if (typeof value !== "string") throw new Bad(field);
  if (!value.isWellFormed()) throw new Bad(field);
  const clean = value.replace(newlines ? CONTROL_EXCEPT_NEWLINE : CONTROL, "").trim();
  if (clean.length > max || (required && !clean)) throw new Bad(field);
  return clean;
}

export function httpsUrl(value, field, { prefixes = null, hosts = null } = {}) {
  const raw = text(value, field, 500);
  if (!raw) return "";
  let u;
  try { u = new URL(raw); } catch { throw new Bad(field); }
  if (u.protocol !== "https:") throw new Bad(field);
  if (u.username || u.password) throw new Bad(field);
  if (u.href.length > 500) throw new Bad(field);
  if (prefixes && !prefixes.some((p) => u.href.startsWith(p))) throw new Bad(field);
  if (hosts && !hosts.includes(u.hostname)) throw new Bad(field);
  return u.href;
}

export function stop(d) {
  if (!d || typeof d !== "object") throw new Bad("stop");
  if (typeof d.time !== "string" || !TIME.test(d.time)) throw new Bad("time");
  const notes = d.notes ?? [];
  if (!Array.isArray(notes) || notes.length > 4) throw new Bad("notes");
  return {
    time: d.time,
    name: text(d.name, "name", 80, { required: true }),
    address: text(d.address, "address", 160),
    mapsUrl: httpsUrl(d.mapsUrl, "mapsUrl"),
    bookingUrl: httpsUrl(d.bookingUrl, "bookingUrl"),
    notes: notes.map((n) => text(n, "notes", 300)).filter(Boolean),
    rate: d.rate === true,
  };
}

export function details(d) {
  if (!d || typeof d !== "object") throw new Bad("details");
  if (typeof d.date !== "string" || !DATE.test(d.date)) throw new Bad("date");
  // Real dates only: 02-30 rolls over to 03-02, and an invalid date's toJSON() is null.
  if (new Date(d.date + "T00:00:00Z").toJSON()?.slice(0, 10) !== d.date) throw new Bad("date");
  return {
    title: text(d.title, "title", 80, { required: true }),
    date: d.date,
    area: text(d.area, "area", 80),
    about: text(d.about, "about", 500, { newlines: true }),
    walletUrl: httpsUrl(d.walletUrl, "walletUrl"),
  };
}

export function personName(value, field) {
  return text(value, field, 40, { required: true });
}

export function mapsShareUrl(value) {
  return httpsUrl(value, "mapsShareUrl", { prefixes: MAPS_SHARE_PREFIXES });
}

// A chat message: the text keeps its line breaks; clientId lets a retry be recognised; ask (the ✨
// button, or text starting with @Catalyst) makes Catalyst answer. Other fields, like by, are dropped:
// the sender is always the session's role.
export function message(m) {
  const out = { text: text(m.text, "text", 1000, { required: true, newlines: true }) };
  if (typeof m.clientId !== "string" || !CLIENT_ID.test(m.clientId)) throw new Bad("clientId");
  out.clientId = m.clientId;
  out.ask = m.ask === true || /^@catalyst\b/i.test(out.text);
  return out;
}

// Pause Catalyst for up to a day; 0 resumes it.
export function pauseMinutes(m) {
  if (!Number.isInteger(m) || m < 0 || m > 1440) throw new Bad("pauseMinutes");
  return m;
}

// A tap on the night (Plan 5 spec §2). Only known fields are copied; the role comes from the session.
export const NIGHT_TYPES = ["start", "done", "skip", "late", "undo", "rate", "end", "reset"];
export function night(a) {
  if (!a || typeof a !== "object" || !NIGHT_TYPES.includes(a.type)) throw new Bad("type");
  const out = { type: a.type };
  if (["done", "skip", "late", "undo", "rate"].includes(a.type)) {
    if (!isId(a.stopId)) throw new Bad("stopId");
    out.stopId = a.stopId;
  }
  if (a.type === "late") {
    if (![10, 20, 30].includes(a.minutes)) throw new Bad("minutes");
    out.minutes = a.minutes;
  }
  if (a.type === "rate") {
    if (!Number.isInteger(a.score) || a.score < 1 || a.score > 5) throw new Bad("score");
    out.score = a.score;
  }
  return out;
}

// The Codex login the owner loads (spec §8): the three fields, from a body or from a codex auth.json
// (which keeps them under "tokens"). Nothing else is stored.
export function codexLogin(body) {
  const t = body?.tokens && typeof body.tokens === "object" ? body.tokens : body;
  const field = (name, max) => {
    const s = t?.[name];
    if (typeof s !== "string" || !s || s.length > max || !/^[\x21-\x7e]+$/.test(s)) throw new Bad(name);
    return s;
  };
  return { access_token: field("access_token", 8000), refresh_token: field("refresh_token", 2000), account_id: field("account_id", 200) };
}

// Copies only known fields: a "by" field sent by the client is dropped here (the role comes from the session).
export function action(a) {
  if (!a || typeof a !== "object" || !ACTION_TYPES.includes(a.type)) throw new Bad("type");
  const out = { type: a.type };
  if (a.type === "propose" || a.type === "change") {
    if (a.target !== "new" && a.target !== "details" && !isId(a.target)) throw new Bad("target");
    if (!KINDS.includes(a.kind)) throw new Bad("kind");
    out.target = a.target;
    out.kind = a.kind;
    out.data = a.kind === "remove" ? null : a.target === "details" ? details(a.data) : stop(a.data);
  }
  if (a.type !== "propose") {
    if (!isId(a.proposalId)) throw new Bad("proposalId");
    out.proposalId = a.proposalId;
  }
  return out;
}
