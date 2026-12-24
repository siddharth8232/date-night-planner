import { WORDS as t } from "./config.js";
import { finale, fmtDate, fmtTime, mapsLink, walkLink } from "./lib.js";
import { currentStop, entryOf, nightStops } from "../worker/src/night.js";
import { $, el, outLink } from "./ui.js";
import { wayLinks } from "./forms.js";

// The night (Plan 5 spec §3): the Worker's shared night, drawn the same on both phones. Every tap is one
// request, and the screen changes only when the Worker has answered.
// api = { state: () => ({ plan, me, ai }), night: (action) => Promise<{ status }>, back: () => void, saveMe } (forms.js wayLinks)
let api;
let drawn = ""; // what the list shows now, so a chat message doesn't redraw it

export function wireNight(planApi) {
  api = planApi;
  $("nightStops").onclick = (e) => {
    const b = e.target.closest("button[data-tap]");
    if (b) press(b, JSON.parse(b.dataset.tap));
  };
  $("endNight").onclick = (e) => press(e.currentTarget, { type: "end" });
  $("restart").onclick = (e) => confirm(t.startOverAsk) && press(e.currentTarget, { type: "reset" });
  $("backToPlan").onclick = () => api.back();
}

// Disabled while in flight, so a double tap sends once. The list may be redrawn before it comes back.
async function press(button, action) {
  button.disabled = true;
  await api.night(action);
  button.disabled = false;
}

const clock = (ms) => fmtTime(new Date(ms).toTimeString().slice(0, 5));
const tap = (label, action, cls = "btn btn--ghost btn--small") =>
  el("button", { type: "button", class: cls, "data-tap": JSON.stringify(action) }, label);
const score = (n) => (n ? t.score(n) : "—");

export function renderNight() {
  const { plan, me, ai } = api.state();
  const night = plan.night;
  if (!night) return;
  const names = { host: plan.people.host.name, guest: plan.people.guest.name };
  const other = me === "host" ? "guest" : "host";
  const stops = nightStops(plan);
  const cur = currentStop(plan);
  const ended = Boolean(night.endedAt);
  $("journeyTitle").textContent = plan.details.title;
  $("journeyMeta").textContent = [fmtDate(plan.details.date), plan.details.area].filter(Boolean).join(" · ");
  $("journeyStep").textContent = t.step(cur ? stops.findIndex((s) => s.id === cur.id) : stops.length, stops.length);

  // A redraw replays the card's animation and shuts the Late menu, so it waits until something on it changes.
  const key = JSON.stringify([night, stops, plan.people, me, ai]); // people: names, and the Track live link
  if (key === drawn) return;
  drawn = key;

  const late = cur && !ended ? entryOf(night, cur.id) : null;
  $("behind").hidden = !late?.late;
  if (late?.late) $("behind").textContent = t.behind(late.late, names[late.lateBy], clock(late.lateAt));

  $("nightStops").replaceChildren(...stops.map((s, i) => {
    const e = entryOf(night, s.id);
    const state = e.status || (s.id === cur?.id ? "current" : "locked");
    const mine = night.scores[me]?.[s.id] || 0;
    const theyScored = night.othersRated?.includes(s.id);
    const undo = !ended && [" · ", tap(t.undo, { type: "undo", stopId: s.id }, "linkish")];
    return el("li", { class: `stop is-${state}`, "data-stop": s.id },
      el("span", { class: "stop__dot", "aria-hidden": "true" }),
      el("span", { class: "stop__time" }, fmtTime(s.time)),
      el("h3", { class: "stop__name" }, s.name),
      s.address && el("p", { class: "stop__where" }, s.address),
      state === "done" && el("p", { class: "stop__by" }, t.doneBy(clock(e.at), names[e.by]), undo),
      state === "skipped" && el("p", { class: "stop__by" }, t.skippedBy(names[e.by]), undo),
      state === "done" && s.rate && !ended && el("div", { class: "rate" },
        el("p", { class: "rate__label" }, t.rateLabel),
        el("div", { class: "rate__row" }, t.rateValues.map((v, k) => {
          const b = tap(`${v}%`, { type: "rate", stopId: s.id, score: k + 1 }, `rate__btn${k < mine ? " is-on" : ""}`);
          b.setAttribute("aria-label", t.score(k + 1));
          return b;
        })),
        theyScored && el("p", { class: "rate__them" }, t.theyScored(names[other]))),
      state === "current" && el("div", { class: "stop__body" },
        s.notes.map((n) => el("p", { class: "stop__note" }, n)),
        // ponytail: walks from the stop before in the list, even if that one was skipped
        el("p", { class: "entry__links" }, outLink(mapsLink(s), "📍 Maps"), i > 0 && outLink(walkLink(stops[i - 1], s), t.walk)),
        i === 0 && !ended && el("p", { class: "entry__links" }, wayLinks(api)), // on the way to the first stop
        !ended && el("div", { class: "stop__foot" },
          tap(t.done, { type: "done", stopId: s.id }, "btn btn--small"),
          el("details", { class: "late" },
            el("summary", { class: "btn btn--ghost btn--small" }, t.late),
            [10, 20, 30].map((m) => tap(t.lateBy(m), { type: "late", stopId: s.id, minutes: m }))),
          tap(t.skip, { type: "skip", stopId: s.id }))),
    );
  }));

  $("endNight").hidden = ended || Boolean(cur);
  $("finale").hidden = !ended;
  if (!ended) return;
  $("creditPeople").textContent = `${names.host} & ${names.guest}`;
  $("creditAi").hidden = !ai; // a Worker without Catalyst doesn't credit it
  const { rated, winners } = finale(stops, night, me);
  $("winnerLabel").textContent = t.winner;
  $("boardLabel").textContent = t.board;
  $("finaleTitle").textContent = t.finale;
  $("verdict").hidden = $("boardCard").hidden = !rated.length; // no scores: no winner
  if (!rated.length) return;
  const w = winners[0];
  $("champ").textContent = winners.map((r) => r.name).join(" & ");
  $("champSub").textContent = winners.length > 1 ? t.tie : t.best(score(w.mine), names[other], score(w.theirs));
  $("board").replaceChildren(...rated.map((r) =>
    el("li", {}, el("b", {}, r.name), el("span", {}, t.both(score(r.mine), names[other], score(r.theirs))))));
}
