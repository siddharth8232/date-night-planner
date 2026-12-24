import { WORDS as t } from "./config.js";
import { fmtDate, fmtTime, nightStops, results } from "./lib.js";
import { $, el, show } from "./ui.js";

const key = (planId) => `dnp:${planId}:night`;
function load(planId) {
  try {
    return JSON.parse(localStorage.getItem(key(planId))) || null;
  } catch {
    return null;
  }
}
export const nightOn = (planId) => Boolean(load(planId)?.on);
export const clearNight = (planId) => localStorage.removeItem(key(planId));

// The night (spec §7 screen 6): v1's journey over the agreed stops. Stops unlock one at a time;
// progress and scores stay on this phone, keyed by stop id.
export function startNight(plan, planId, back) {
  const stops = nightStops(plan);
  const st = { current: 0, scores: {}, ...load(planId), on: true };
  st.current = Math.min(st.current, stops.length);
  const save = () => localStorage.setItem(key(planId), JSON.stringify(st));
  save();

  $("journeyTitle").textContent = plan.details.title;
  $("journeyMeta").textContent = [fmtDate(plan.details.date), plan.details.area].filter(Boolean).join(" · ");
  const list = $("nightStops");
  list.replaceChildren(...stops.map((s, i) => el("li", { class: "stop is-locked", "data-i": i },
    el("span", { class: "stop__dot", "aria-hidden": "true" }),
    el("span", { class: "stop__time" }, fmtTime(s.time)),
    el("h3", { class: "stop__name" }, s.name),
    s.address && el("p", { class: "stop__where" }, s.address),
    el("p", { class: "stop__next" }, t.next),
    el("p", { class: "stop__score", "data-score": true }),
    el("p", { class: "stop__revisit" }, "Tap to revisit ↩"),
    el("div", { class: "stop__body" },
      s.notes.map((n) => el("p", { class: "stop__note" }, n)),
      s.rate && el("div", { class: "rate" },
        el("p", { class: "rate__label" }, t.rateLabel),
        el("div", { class: "rate__row" }, t.rateValues.map((v, k) =>
          el("button", { type: "button", class: "rate__btn", "data-n": k + 1, "aria-label": t.score(k + 1) }, `${v}%`)))),
      el("div", { class: "stop__foot" },
        i > 0 && el("button", { type: "button", class: "btn btn--ghost btn--small", "data-back": true }, "← Back"),
        el("button", { type: "button", class: "btn btn--small", "data-next": true }))))));

  function render() {
    [...list.children].forEach((li, i) => {
      const s = stops[i];
      const n = st.scores[s.id] || 0;
      li.className = `stop ${i < st.current ? "is-done" : i === st.current ? "is-current" : "is-locked"}`;
      if (i < st.current) li.tabIndex = 0;
      else li.removeAttribute("tabindex");
      li.querySelectorAll(".rate__btn").forEach((b) => b.classList.toggle("is-on", +b.dataset.n <= n));
      li.querySelector("[data-score]").textContent = s.rate && n ? `${t.rateLabel} ${t.score(n)} ✓` : "";
      const next = li.querySelector("[data-next]");
      next.disabled = s.rate && !n;
      next.textContent = next.disabled ? "Score it first" : i === stops.length - 1 ? "That's the evening" : "Next stop →";
    });
    $("journeyStep").textContent = t.step(st.current, stops.length);
    const done = st.current >= stops.length;
    $("finale").hidden = !done;
    if (done) finale();
  }

  function goTo(i) {
    st.current = Math.max(0, Math.min(i, stops.length));
    save();
    render();
    const target = st.current < stops.length ? list.children[st.current] : $("finale");
    target.scrollIntoView({ behavior: "smooth", block: st.current < stops.length ? "center" : "start" });
  }

  function finale() {
    const { rated, winners } = results(stops, st.scores);
    $("winnerLabel").textContent = t.winner;
    $("boardLabel").textContent = t.board;
    $("finaleTitle").textContent = t.finale;
    $("verdict").hidden = $("boardCard").hidden = !rated.length; // no rated stops: no winner
    if (!rated.length) return;
    const top = winners[0];
    $("champ").textContent = winners.map((w) => w.name).join(" & ");
    $("champSub").textContent = winners.length > 1
      ? `A dead heat at ${t.score(top.n)}, which means we have to do this again.`
      : `${t.score(top.n)}, the best of the night.`;
    $("board").replaceChildren(...rated.map((r) => el("li", {}, el("b", {}, r.name), el("span", {}, t.score(r.n)))));
  }

  list.onclick = (e) => {
    const rate = e.target.closest(".rate__btn");
    if (rate) {
      st.scores[stops[+rate.closest(".stop").dataset.i].id] = +rate.dataset.n;
      save();
      render();
      return;
    }
    if (e.target.closest("[data-back]")) return goTo(st.current - 1);
    const next = e.target.closest("[data-next]");
    if (next && !next.disabled) return goTo(st.current + 1);
    const done = e.target.closest(".stop.is-done"); // tapping a finished stop returns to it
    if (done) goTo(+done.dataset.i);
  };
  list.onkeydown = (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    const li = e.target.closest(".stop.is-done");
    if (li && e.target === li) {
      e.preventDefault();
      goTo(+li.dataset.i);
    }
  };
  $("backFinale").onclick = () => goTo(stops.length - 1);
  $("restart").onclick = () => {
    st.current = 0;
    st.scores = {};
    save();
    render();
    window.scrollTo({ top: 0 });
  };
  $("backToPlan").onclick = () => {
    st.on = false;
    save();
    back();
  };
  show("night");
  render();
}
