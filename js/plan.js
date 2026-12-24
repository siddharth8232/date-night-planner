import { call, session } from "./api.js";
import { WORDS } from "./config.js";
import { DETAIL_FIELDS, STOP_FIELDS, calendarLink, changes, errorText, fmtDate, fmtTime, icsFile, mapsLink, onDate, parseHash, plainLink, routeLink, statusLine, tellText } from "./lib.js";
import { nothingPending, sortStops, waitingFor } from "../worker/src/rules.js";
import { $, el, message, outLink, playSong, share, show, toast } from "./ui.js";
import { openDetailsForm, openStopForm, wayLinks } from "./forms.js";
import { renderChat, schedule, startChat } from "./chat.js";
import { renderNight, wireNight } from "./night.js";
import { nightStops } from "../worker/src/night.js";

let planId = "";
let token = "";
let state = null; // { version, plan, me, ai } from GET /api/plans/:id; ai: this Worker has Catalyst
let gone = false; // the plan was deleted: stop asking for it
let away = false; // this phone went back to the plan while the night is on
const api = { state: () => state, act, send, refresh, cards, pause, night, back, saveMe };

export async function startPlan(id) {
  planId = id;
  token = session.get(id);
  wire();
  if (!(await refresh())) return;
  history.replaceState(null, "", `#p=${id}`); // signed in: the key isn't needed any more
  if ($("night").hidden) show("plan"); // the first render opens the night if it's on
  startChat(planId, api); // the chat sheet, and the poll timer behind it
}

// GET ?since=<version>: 204 means nothing changed.
async function refresh() {
  if (gone) return false;
  const r = await call("GET", `/api/plans/${planId}${state ? `?since=${state.version}` : ""}`, { token });
  if (r.status === 204) return true;
  if (r.status === 200) {
    if (state && r.body.version < state.version) return true; // an older answer arrived late
    state = r.body;
    render();
    return true;
  }
  if (r.status === 0 && state) return false; // a poll failed: try again next time
  if (r.status === 0) message("Can't reach the planner", "Check your connection, then reload the page.");
  else if (!state && r.status !== 401 && r.status !== 404) message("Can't load the plan", errorText(r.status, r.body));
  else fail(r);
  return false;
}

// Errors from any plan call (spec §7 error table). 400s are shown by the form that sent them.
function fail(r) {
  if (r.status === 401) {
    session.clear(planId);
    if (parseHash(location.hash).key) location.reload(); // back to sign-in
    else {
      gone = true; // signed in, the key left the address: only their own link can sign in again
      message("You're signed out", "Open your own link again to sign in.");
    }
  } else if (r.status === 404) {
    gone = true;
    session.clear(planId);
    message("Plan not found", errorText(404));
  } else if (r.status === 409) {
    toast(errorText(409));
    refresh();
  } else {
    toast(errorText(r.status, r.body));
  }
}

async function act(action) {
  const r = await call("POST", `/api/plans/${planId}/actions`, { body: action, token });
  if (r.status === 200) await refresh();
  else if (r.status !== 400) fail(r);
  return r;
}

// A tap on the night. 409 means the other phone got there first: just show what happened.
async function night(action) {
  const r = await call("POST", `/api/plans/${planId}/night`, { body: action, token });
  if (r.status === 200 || r.status === 409) await refresh();
  else fail(r);
  return r;
}

// Your Google Maps live link (On my way). 400 is shown by the sheet.
async function saveMe(body) {
  const r = await call("POST", `/api/plans/${planId}/me`, { body, token });
  if (r.status === 200) await refresh();
  else if (r.status !== 400) fail(r);
  return r;
}

// A chat message. 0 and 400 are shown by the chat, which keeps the text to send again.
async function send(body) {
  const r = await call("POST", `/api/plans/${planId}/messages`, { body, token });
  if (r.status === 200) await refresh();
  else if (r.status !== 0 && r.status !== 400) fail(r);
  return r;
}

// Pause Catalyst for an hour, or resume it (0), for both people.
async function pause(minutes) {
  const r = await call("POST", `/api/plans/${planId}/catalyst`, { body: { pauseMinutes: minutes }, token });
  if (r.status === 200) await refresh();
  else fail(r);
  return r;
}

// A button that sends one action: disabled while it's in flight, so a double tap can't send it twice.
async function press(e, action) {
  const button = e.currentTarget;
  button.disabled = true;
  const r = await act(action);
  button.disabled = false;
  if (r.status === 400) toast(errorText(400, r.body));
}

const namesOf = (plan) => ({ host: plan.people.host.name, guest: plan.people.guest.name, catalyst: WORDS.aiName });

function render() {
  const { plan, me } = state;
  const names = namesOf(plan);
  $("planTitle").textContent = plan.details.title;
  $("planMeta").textContent = [fmtDate(plan.details.date), plan.details.area].filter(Boolean).join(" · ");
  const agreed = nightStops(plan);
  $("planLinks").replaceChildren(...[
    agreed.length > 1 && outLink(routeLink(agreed), WORDS.route),
    agreed.length > 0 && outLink(calendarLink(plan), WORDS.gcal),
    agreed.length > 0 && el("button", { type: "button", class: "linkish", onclick: downloadIcs }, WORDS.ics),
    ...wayLinks(api, onDate(plan.details.date, Date.now())),
  ].filter(Boolean));
  const n = waitingFor(plan, me);
  $("waiting").hidden = !n;
  $("waiting").textContent = WORDS.waiting(n);
  const details = { id: "details", agreed: plan.details, pending: plan.detailsPending };
  $("planStops").replaceChildren(detailsCard(details, me, names), ...sortStops(plan.stops).map((s) => stopCard(s, me, names)));
  $("noStops").hidden = plan.stops.length > 0;
  $("tell").textContent = `Tell ${names[me === "host" ? "guest" : "host"]} ↗`;
  const ready = nothingPending(plan) && plan.stops.some((s) => s.agreed);
  $("startNight").textContent = plan.night ? WORDS.backToNight : WORDS.startNight;
  $("startNight").disabled = !plan.night && !ready;
  $("startHint").textContent = plan.night || ready ? "" : plan.stops.length ? "Start once nothing is waiting for a yes." : "Add a stop to start.";
  $("deletePlan").hidden = me !== "host";
  renderNight();
  renderChat();
  follow();
}

// Both phones follow the shared night: it opens when either person starts it, unless this phone went
// back to the plan, and it closes on Start over.
function follow() {
  const onNight = !$("night").hidden;
  if (state.plan.night && !away && !onNight) openNight();
  if (!state.plan.night) {
    away = false;
    if (onNight) {
      show("plan");
      schedule(); // back to the 30 s poll
    }
  }
}

// The cards under one of Catalyst's chat messages: its proposals that are still waiting, drawn exactly
// like the timeline's, so approving in either place is the same action.
function cards(ids) {
  const { plan, me } = state;
  const names = namesOf(plan);
  return ids.flatMap((id) => {
    if (plan.detailsPending?.id === id) return [detailsCard({ id: "details", agreed: plan.details, pending: plan.detailsPending }, me, names)];
    const s = plan.stops.find((x) => x.pending?.id === id);
    return s ? [stopCard(s, me, names)] : [];
  });
}

function stopCard(s, me, names) {
  const p = s.pending;
  const shown = p && p.kind !== "remove" ? p.data : s.agreed;
  const st = statusLine(s, me, names);
  const edit = () => openStopForm(api, s.id, st.state === "theirs" ? "Change it" : "Edit this stop");
  return el("li", { class: p ? "entry entry--pending" : "entry", "data-stop": s.id },
    el("p", { class: "entry__time" }, fmtTime(shown.time)),
    el("h3", { class: "entry__name" }, shown.name),
    shown.address && el("p", { class: "entry__where" }, shown.address),
    shown.notes.length > 0 && el("ul", { class: "entry__notes" }, shown.notes.map((n) => el("li", {}, n))),
    el("p", { class: "entry__links" },
      outLink(mapsLink(shown), "📍 Maps"),
      shown.bookingUrl && outLink(shown.bookingUrl, "🔗 Booking")),
    el("p", { class: `status status--${st.state}` }, st.text),
    p?.unverified && el("p", { class: "entry__check" }, WORDS.checkPlace),
    p?.kind === "edit" && diffList(changes(s.agreed, p.data, STOP_FIELDS)),
    buttons(s, st.state, edit, true),
  );
}

function detailsCard(d, me, names) {
  const p = d.pending;
  const shown = p ? p.data : d.agreed;
  const st = statusLine(d, me, names);
  return el("li", { class: p ? "entry entry--pending" : "entry", "data-stop": "details" },
    el("p", { class: "entry__time" }, "Details"),
    el("h3", { class: "entry__name" }, shown.title),
    el("p", { class: "entry__where" }, [fmtDate(shown.date), shown.area].filter(Boolean).join(" · ")),
    shown.about && el("p", { class: "entry__about" }, shown.about),
    shown.walletUrl && el("p", { class: "entry__links" }, outLink(shown.walletUrl, "🎟 Wallet ticket")),
    el("p", { class: `status status--${st.state}` }, st.text),
    p && diffList(changes(d.agreed, p.data, DETAIL_FIELDS)),
    buttons(d, st.state, () => openDetailsForm(api), false),
  );
}

const diffList = (list) =>
  list.length > 0 &&
  el("ul", { class: "diff" }, list.map((c) => el("li", {}, `${c.label}: `, el("b", {}, c.from || "—"), " → ", el("b", {}, c.to || "—"))));

function buttons(entry, state, edit, removable) {
  const p = entry.pending;
  const b = (label, onclick, main = false) =>
    el("button", { type: "button", class: main ? "btn btn--small" : "btn btn--ghost btn--small", onclick }, label);
  const row = (...kids) => el("div", { class: "entry__actions" }, ...kids);
  if (state === "agreed") {
    return row(b("✎ Edit", edit), removable && b("Remove", (e) => press(e, { type: "propose", target: entry.id, kind: "remove" })));
  }
  if (state === "mine") return row(b("Undo", (e) => press(e, { type: "undo", proposalId: p.id })));
  if (state === "theirs") {
    return row(
      b("✓ Approve", (e) => press(e, { type: "approve", proposalId: p.id }), true),
      b("✎ Change it", edit),
      b("✗ Decline", (e) => press(e, { type: "decline", proposalId: p.id })),
    );
  }
  return null; // approved: waiting for the other person
}

function wire() {
  wireNight(api);
  $("addStop").onclick = () => openStopForm(api, null, "Add a stop");
  $("tell").onclick = () => share(tellText(state.plan, state.me, plainLink(location.origin + location.pathname, planId)));
  $("startNight").onclick = async (e) => {
    playSong(); // first, inside the tap
    if (state.plan.night) return openNight();
    const button = e.currentTarget;
    button.disabled = true;
    await night({ type: "start" }); // its refresh opens the night on this phone
    render(); // sets the button again, whatever the answer was
  };
  $("deletePlan").onclick = deletePlan;
}

function openNight() {
  away = false;
  if ($("song").paused) {
    // A reload reopens the night without a tap, and iPhone plays audio only from one: offer the song.
    const mute = $("mute");
    mute.querySelector(".np-icon").textContent = "🔇";
    mute.setAttribute("aria-label", "Play the song");
    mute.onclick = playSong;
    mute.hidden = false;
  }
  show("night");
  schedule(); // the 5 s poll starts now, not after the 30 s one already waiting
}

function back() {
  away = true;
  show("plan");
  schedule();
}

// The .ics for iPhone Calendar, made on the phone: nothing is sent anywhere.
function downloadIcs() {
  const url = URL.createObjectURL(new Blob([icsFile(state.plan, Date.now())], { type: "text/calendar" }));
  el("a", { href: url, download: "date-night.ics" }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000); // iPhone Safari reads it after its download prompt
}

async function deletePlan() {
  if (!confirm("Delete this plan for both of you? This can't be undone.")) return;
  $("deletePlan").disabled = true; // a second tap would send a second DELETE, and its 404
  const r = await call("DELETE", `/api/plans/${planId}`, { token });
  $("deletePlan").disabled = false;
  if (r.status !== 204) return fail(r);
  gone = true;
  session.clear(planId);
  message("Plan deleted", "It's gone for both of you.");
}
