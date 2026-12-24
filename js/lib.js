// Pure helpers for the page: no DOM, no fetch, no storage. Tested by worker/test/page.test.js.
import { entryOf, nightStops } from "../worker/src/night.js";
import { sortStops } from "../worker/src/rules.js";

// "#p=<plan id>&k=<key>&to=<name>&from=<name>&h=1" → { planId, key, to, from, host, bad }. Ids and keys
// are 22 base64url characters; anything else is dropped, and bad says a plan id was there but malformed.
// to and from are names for the screens before sign-in, cleaned like the server's names and cut to 40
// characters; older links' t= is ignored.
const ID = /^[A-Za-z0-9_-]{22}$/;
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g; // as worker/src/validate.js
export function parseHash(hash) {
  const q = new URLSearchParams(String(hash).replace(/^#/, ""));
  const ok = (v) => (ID.test(v ?? "") ? v : "");
  const name = (k) => Array.from((q.get(k) || "").replace(CONTROL, "").trim()).slice(0, 40).join("");
  const p = q.get("p");
  return { planId: ok(p), key: ok(q.get("k")), to: name("to"), from: name("from"), host: q.get("h") === "1", bad: p !== null && !ok(p) };
}

// The two sign-in links shown once at creation. Each names its person ("to"), the guest's also names the
// host ("from"), and the host's has h=1 so the host skips the ask. Page hints only: the key alone decides
// the role, and a changed name only changes that phone's own screen.
export function planLinks(base, planId, keys, names) {
  const link = (key, extra) => `${base}#${new URLSearchParams({ p: planId, k: key, ...extra })}`;
  return { host: link(keys.host, { to: names.host, h: "1" }), guest: link(keys.guest, { to: names.guest, from: names.host }) };
}

// The link in "Tell her": no key, because she is already signed in (spec §7).
export const plainLink = (base, planId) => `${base}#p=${planId}`;

// "19:05" → "7:05 PM"
export function fmtTime(t) {
  const [h, m] = t.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

// "2027-01-09" → "Saturday, January 9". Read in UTC so no timezone can move the day.
export function fmtDate(d) {
  return new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", {
    weekday: "long", month: "long", day: "numeric", timeZone: "UTC",
  });
}

// Where a link really goes, shown beside every link a person or the AI typed (spec §9).
// "" for anything that isn't https, so it is never made a link.
export function hostOf(url) {
  try {
    const u = new URL(url);
    return u.protocol === "https:" ? u.hostname.replace(/^www\./, "") : "";
  } catch {
    return "";
  }
}

export function mapsLink(stop) {
  if (hostOf(stop.mapsUrl)) return stop.mapsUrl;
  const q = [stop.name, stop.address].filter(Boolean).join(", ");
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
}

// Walking directions in Google Maps from one stop to the next (spec §9). A place is its name and address.
const place = (s) => [s.name, s.address].filter(Boolean).join(", ");
export function walkLink(from, to) {
  return `https://www.google.com/maps/dir/?${new URLSearchParams({ api: "1", origin: place(from), destination: place(to), travelmode: "walking" })}`;
}

// The whole route in Google Maps: first stop to last, the ones between as waypoints. "" with under two.
// ponytail: phone browsers take only 3 waypoints, so a night of 6+ stops drops some; split the route if that bites
export function routeLink(stops) {
  if (stops.length < 2) return "";
  const q = { api: "1", origin: place(stops[0]), destination: place(stops.at(-1)), travelmode: "walking" };
  if (stops.length > 2) q.waypoints = stops.slice(1, -1).map(place).join("|");
  return `https://www.google.com/maps/dir/?${new URLSearchParams(q)}`;
}

// A floating local time for calendars, "20270109T190000". Before 05:00 is the next morning.
function stamp(date, time, addMinutes = 0) {
  const [y, mo, d] = date.split("-").map(Number);
  const [h, m] = time.split(":").map(Number);
  return new Date(Date.UTC(y, mo - 1, d + (h < 5 ? 1 : 0), h, m + addMinutes)).toISOString().slice(0, 19).replace(/[-:]/g, "");
}
const when = (plan, stops) => [stamp(plan.details.date, stops[0].time), stamp(plan.details.date, stops.at(-1).time, 90)];
const agenda = (stops) => stops.map((s) => `${fmtTime(s.time)} ${place(s)}`).join("\n");

// Google Calendar's ready event (spec §9): the first stop to the last + 90 min. "" with no agreed stop.
export function calendarLink(plan) {
  const stops = nightStops(plan);
  if (!stops.length) return "";
  const [start, end] = when(plan, stops);
  const q = { action: "TEMPLATE", text: plan.details.title, dates: `${start}/${end}`, location: place(stops[0]), details: agenda(stops) };
  return `https://calendar.google.com/calendar/render?${new URLSearchParams(q)}`;
}

// The same event as an .ics file for iPhone. Text is escaped as RFC 5545 asks, so a name can't add a field.
// ponytail: lines aren't folded at 75 octets; calendars read long lines, fold them if one doesn't.
const icsText = (v) => String(v).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n|\r/g, "\\n");
export function icsFile(plan, now) {
  const stops = nightStops(plan);
  const [start, end] = when(plan, stops);
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Date Night Planner//EN", "BEGIN:VEVENT",
    `UID:${plan.id}@date-night-planner`,
    `DTSTAMP:${new Date(now).toISOString().slice(0, 19).replace(/[-:]/g, "")}Z`,
    `DTSTART:${start}`, `DTEND:${end}`,
    `SUMMARY:${icsText(plan.details.title)}`,
    `LOCATION:${icsText(place(stops[0]))}`,
    `DESCRIPTION:${icsText(agenda(stops))}`,
    "END:VEVENT", "END:VCALENDAR", "",
  ].join("\r\n");
}

// 📍 On my way (spec §9): WhatsApp to the other person, ready to share a live location.
export const waLink = (phone) => `https://wa.me/${phone}?text=${encodeURIComponent("On my way, sharing my live location 📍")}`;

// Is it the plan's date on this phone? On my way shows in the plan header on the day.
export function onDate(date, now) {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}` === date;
}

export const STOP_FIELDS = [
  ["time", "Time"], ["name", "Place"], ["address", "Address"], ["notes", "Notes"],
  ["mapsUrl", "Maps link"], ["bookingUrl", "Booking link"], ["rate", "Rating"],
];
export const DETAIL_FIELDS = [
  ["title", "Title"], ["date", "Date"], ["area", "Area"], ["about", "About us"], ["walletUrl", "Wallet link"],
];

function shown(field, v) {
  if (field === "time" && v) return fmtTime(v);
  if (field === "date" && v) return fmtDate(v);
  if (Array.isArray(v)) return v.join(" / ");
  if (typeof v === "boolean") return v ? "on" : "off";
  return v ?? "";
}

// The "old → new" list for an edit proposal. Compared as values, so ["a / b"] → ["a", "b"] still shows.
export function changes(before, after, fields) {
  return fields
    .filter(([f]) => JSON.stringify(before[f]) !== JSON.stringify(after[f]))
    .map(([f, label]) => ({ label, from: shown(f, before[f]), to: shown(f, after[f]) }));
}

// What a stop or the details card says to the person looking at it, and which buttons it gets:
// agreed → Edit (and Remove); mine → Undo; theirs → Approve / Change it / Decline; approved → none.
// entry is a stop { agreed, pending } or the details as { agreed: details, pending: detailsPending }.
export function statusLine(entry, me, names) {
  const p = entry.pending;
  const other = names[me === "host" ? "guest" : "host"];
  if (!p) return { state: "agreed", text: "✓ Agreed" };
  if (p.by === me) {
    const did = { add: "You added this", edit: "You changed this", remove: "You asked to remove this" }[p.kind];
    return { state: "mine", text: `${did} · waiting for ${other}` };
  }
  if (p.needs.includes(me) && !p.approvals.includes(me)) {
    const who = names[p.by];
    const ai = p.by === "catalyst";
    const text = {
      add: ai ? `NEW · ${who} suggests this` : `NEW · added by ${who}`,
      edit: ai ? `${who} suggests a change` : `${who} changed this`,
      remove: ai ? `Remove? · ${who} suggests it` : `Remove? · ${who} asked`,
    }[p.kind];
    return { state: "theirs", text };
  }
  return { state: "approved", text: `You approved · waiting for ${other}` };
}

// The action a stop form sends, worked out from the plan as it was when the form opened. If someone
// else's change was waiting on that stop, saving the form counters it ("change"). A change that arrived
// while the form was open makes the server answer 409, so it is never countered unseen.
export function stopAction(plan, me, stopId, data) {
  if (!stopId) return { type: "propose", target: "new", kind: "add", data };
  const s = plan.stops.find((x) => x.id === stopId);
  if (!s) return null;
  const kind = s.agreed ? "edit" : "add";
  const p = s.pending;
  if (p && p.by !== me) return { type: "change", proposalId: p.id, target: stopId, kind, data };
  return { type: "propose", target: stopId, kind, data };
}

export function detailsAction(plan, me, data) {
  const p = plan.detailsPending;
  if (p && p.by !== me) return { type: "change", proposalId: p.id, target: "details", kind: "edit", data };
  return { type: "propose", target: "details", kind: "edit", data };
}

// "I changed 2 things in our plan, take a look: <link>"
export function tellText(plan, me, link) {
  const mine = [plan.detailsPending, ...plan.stops.map((s) => s.pending)].filter((p) => p && p.by === me).length;
  if (!mine) return `Take a look at our plan: ${link}`;
  return `I changed ${mine} thing${mine > 1 ? "s" : ""} in our plan, take a look: ${link}`;
}

// "Ask in ChatGPT instead" (spec §5, §8): the plan and the latest messages as a ready question. Like
// Catalyst's input it never holds phone numbers or Maps share links. It has to fit in a link: at most
// 3,000 characters (code points, so never half an emoji). The closing line always stays and the plan is
// cut only if it alone is too long; of the last 10 messages the newest are kept, the oldest drop first.
export function chatgptLink(plan) {
  const who = { host: plan.people.host.name, guest: plan.people.guest.name, catalyst: "Catalyst" };
  const d = plan.details;
  const closing = "Suggest real places and times that fit, and check the timing works.";
  const size = (s) => Array.from(s).length;
  const top = [
    `Help ${who.host} and ${who.guest} plan their date night, "${d.title}", on ${d.date}${d.area ? ` in ${d.area}` : ""}.`,
    d.about && `About it: ${d.about}`,
    "The plan so far:",
    ...sortStops(plan.stops).map((s) => {
      const x = s.pending && s.pending.kind !== "remove" ? s.pending.data : s.agreed;
      return `- ${x.time} ${x.name}${x.address ? `, ${x.address}` : ""}${s.agreed ? "" : " (suggested)"}`;
    }),
  ].filter(Boolean).join("\n");
  const kept = plan.messages.filter((m) => m.by !== "system").slice(-10).map((m) => `${who[m.by]}: ${m.text}`);
  const build = (head) => [head, ...(kept.length ? ["Our latest messages:", ...kept] : []), closing].join("\n");
  while (kept.length && size(build(top)) > 3000) kept.shift();
  const text = build(Array.from(top).slice(0, 3000 - size(closing) - 1).join(""));
  return `https://chatgpt.com/?q=${encodeURIComponent(text.toWellFormed?.() ?? text)}`;
}

// A chat message's clientId: 16 random URL-safe characters (redesign spec §5).
export function clientId() {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_");
}

// The chat's unread dot: is there a message from someone else after the newest one seen here?
// With nothing seen yet (or the seen one pushed out of the last 500), every message counts.
export function unread(messages, seenId, me) {
  const from = messages.findIndex((m) => m.id === seenId) + 1;
  return messages.slice(from).some((m) => m.by !== me);
}

// The finale (Plan 5 spec §3): each rated stop that got a score, with both people's (0 = none), best
// total first, and the stop you both loved most: every stop tied for the best total.
export function finale(stops, night, me) {
  const other = me === "host" ? "guest" : "host";
  const { scores } = night;
  const rated = stops
    // Undo keeps scores, so only stops that are done count: a scored stop that was undone and skipped can't win.
    .filter((s) => s.rate && entryOf(night, s.id).status === "done")
    .map((s) => ({ name: s.name, mine: scores[me]?.[s.id] || 0, theirs: scores[other]?.[s.id] || 0 }))
    .map((r) => ({ ...r, total: r.mine + r.theirs }))
    .filter((r) => r.total)
    .sort((a, b) => b.total - a.total);
  return { rated, winners: rated.filter((r) => r.total === rated[0].total) };
}

const FIELD_TEXT = {
  "host.phone": "Use the full number with its country code, e.g. +1 555 123 4567",
  "guest.phone": "Use the full number with its country code, and not the host's number",
  date: "Pick a real date",
  time: "Pick a time",
  notes: "Up to 4 lines, 300 characters each",
  owner: "Only this site's owner can create plans. Fork the repo to run your own.",
  text: "A message can be up to 1,000 characters",
  mapsShareUrl: "Paste a Google Maps share link (https://maps.app.goo.gl/…)",
};
export const fieldText = (field) => FIELD_TEXT[field] || "Check this";

// One message per error the server can return (spec §6 error bodies, §7 error table).
export function errorText(status, body = {}) {
  if (status === 0) return "Couldn't save, check your connection";
  if (status === 400 && body.error === "turnstile") return "Couldn't check you're human, try again";
  if (status === 400 && body.error === "stops") return "A plan can have up to 30 stops";
  if (status === 400) return body.field ? fieldText(body.field) : "That doesn't look right, check it and try again";
  if (status === 401 && body.error === "owner") return fieldText("owner");
  if (status === 401) return "That number doesn't match this link";
  if (status === 403) return body.error === "host only" ? "Only the host can delete the plan" : "Not allowed for you";
  if (status === 404) return "This plan doesn't exist or was deleted";
  if (status === 409) return "That just changed, here's the latest";
  if (status === 413) return "That's too long";
  if (status === 429) return `Too many tries, try again in ${Math.max(1, Math.ceil((body.retryAfter || 60) / 60))} min`;
  return "Something went wrong, try again";
}
