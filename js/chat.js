import { WORDS } from "./config.js";
import { chatgptLink, clientId, errorText, unread } from "./lib.js";
import { $, covered, el, outLink, toast } from "./ui.js";

// The chat sheet (redesign spec §5): it peeks under the timeline with the latest message and pulls up
// into the whole thread. It also owns the plan's poll timer: every 3 s while open, 5 s on the night,
// 30 s otherwise, never while the page is hidden.
// api = { state: () => ({ plan, me, ai }), refresh, send: (body) => Promise<{ status, body }>,
//         cards: (proposalIds) => [card elements], pause: (minutes) => Promise }
const OPEN_MS = 3_000;
const CLOSED_MS = 30_000;
const NIGHT_MS = 5_000; // the night is live on both phones (Plan 5 spec §3)
let api;
let planId = "";
let timer = 0;
let draft = null; // { text, ask, clientId }: a retry of the same text, sent the same way, reuses its clientId, so it can't post twice
let sending = false; // one send at a time: Enter while one is in flight does nothing

const sheet = () => $("chat");
const isOpen = () => sheet().classList.contains("open");
const seenKey = () => `dnp:${planId}:seen`;

export function startChat(id, planApi) {
  planId = id;
  api = planApi;
  const grab = $("chatGrab");
  const input = $("chatInput");
  let startY = null;
  let dragged = false;
  grab.onpointerdown = (e) => {
    startY = e.clientY;
    grab.setPointerCapture(e.pointerId); // a mouse drag that leaves the handle still ends here
  };
  grab.onpointerup = (e) => {
    const dy = startY === null ? 0 : e.clientY - startY;
    startY = null;
    dragged = Math.abs(dy) > 30;
    if (dragged) setOpen(dy < 0); // drag up opens, drag down closes
  };
  grab.onclick = () => (dragged ? (dragged = false) : setOpen(!isOpen()));
  $("chatPeek").onclick = () => setOpen(true);
  input.onfocus = () => setOpen(true);
  input.oninput = () => grow(input);
  input.onkeydown = (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing && e.keyCode !== 229) {
      e.preventDefault();
      $("chatForm").requestSubmit();
    }
  };
  $("chatForm").onsubmit = (e) => {
    e.preventDefault();
    send();
  };
  // Catalyst (Plan 4): ✨ asks with what's typed; a chip asks a ready question; Pause is for both people.
  $("aiAsk").onclick = () => send(true);
  for (const chip of $("aiChips").children) chip.onclick = () => send(true, chip.dataset.ask);
  $("aiPause").onclick = async () => {
    const button = $("aiPause");
    button.disabled = true;
    await api.pause(Number(button.value));
    button.disabled = false;
  };
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !e.isComposing && isOpen() && !document.querySelector("dialog[open]")) setOpen(false);
  });
  // A tap on the dimmed plan closes the sheet. On click, not pointerdown: the plan is inert until the sheet
  // closes, so the tap can't also press the button under it.
  document.addEventListener("click", (e) => {
    if (isOpen() && !sheet().contains(e.target) && !e.target.closest("dialog, #mute")) setOpen(false);
  });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) api.refresh();
  });
  renderChat();
  schedule();
}

// The poll: one timer, restarted whenever the sheet opens or closes, or the night screen opens or closes.
export function schedule() {
  clearTimeout(timer);
  timer = setTimeout(async () => {
    if (!document.hidden && !sheet().hidden) await api.refresh();
    renderChat(); // a pause runs out with no news from the Worker
    schedule();
  }, isOpen() ? OPEN_MS : $("night").hidden ? CLOSED_MS : NIGHT_MS);
}

function setOpen(open) {
  if (open === isOpen()) return;
  sheet().classList.toggle("open", open);
  covered(open);
  $("chatGrab").setAttribute("aria-expanded", String(open));
  if (open) api.refresh();
  else $("chatInput").blur();
  renderChat();
  if (open) $("thread").scrollTop = $("thread").scrollHeight; // it was display:none, so it had no scroll position
  schedule();
}

// ask: Catalyst must answer. preset: a chip's question, sent without touching what's in the box.
async function send(ask = false, preset = "") {
  const input = $("chatInput");
  const text = preset || input.value.trim();
  if (!text || sending) return;
  if (!draft || draft.text !== text || draft.ask !== ask) draft = { text, ask, clientId: clientId() };
  if (ask) setOpen(true); // the answer comes in the thread
  const button = $("chatForm").querySelector('button[type="submit"]');
  sending = button.disabled = true;
  const r = await api.send({ text: draft.text, clientId: draft.clientId, ask });
  sending = button.disabled = false;
  if (r.status === 200) {
    draft = null;
    if (!preset && input.value.trim() === text) input.value = ""; // anything typed while it was sending stays
    grow(input);
  } else if (r.status === 0 || r.status === 400) {
    toast(errorText(r.status, r.body)); // the text stays in the box, ready to send again
  }
}

const grow = (input) => {
  input.style.height = "auto";
  input.style.height = `${Math.min(input.scrollHeight, 120)}px`;
};

// Draws the thread, the peek line and the unread dot from the plan. Text only ever goes in as text.
export function renderChat() {
  const s = api?.state();
  if (!s) return;
  const { plan, me, ai } = s;
  const other = me === "host" ? "guest" : "host";
  const names = { [me]: "You", [other]: plan.people[other].name, catalyst: `✨ ${WORDS.aiName}`, system: "" };
  const list = plan.messages;
  const last = list.at(-1);
  $("chatInput").placeholder = WORDS.messageTo(plan.people[other].name, ai);
  $("chatPeek").textContent = !last ? WORDS.noMessages : last.by === "system" ? last.text : `${names[last.by]}: ${last.text}`;
  // Catalyst's parts show only when this Worker has a Codex login (spec §2).
  const paused = plan.catalyst.pausedUntil > Date.now();
  $("aiBar").hidden = $("aiChips").hidden = $("aiAsk").hidden = !ai;
  $("aiState").textContent = paused ? WORDS.aiPaused : WORDS.aiReads;
  $("aiPause").textContent = paused ? "Resume" : "Pause";
  $("aiPause").value = paused ? "0" : "60"; // minutes: what a tap sends, always the same as its label says
  $("aiTyping").hidden = !ai || !(plan.catalyst.ask || plan.catalyst.asking); // ask: posted, the check not started yet

  const thread = $("thread");
  const atBottom = thread.scrollHeight - thread.scrollTop - thread.clientHeight < 40;
  const item = (m) => {
    const kind = m.by === me ? "me" : m.by === "catalyst" ? "ai" : m.by === "system" ? "system" : "them";
    return el("li", { class: `msg msg--${kind}`, "data-id": m.id },
      kind !== "me" && kind !== "system" && el("span", { class: "msg__who" }, names[m.by]),
      el("span", { class: "msg__text" }, m.text),
      m.fallback && el("span", {}, " ", outLink(chatgptLink(plan), WORDS.askChatGPT)),
      m.proposalIds?.length > 0 && el("ul", { class: "msg__cards", "data-ids": m.proposalIds.join(" ") }));
  };
  // Catalyst's hello opens the thread while Catalyst is on. It isn't stored.
  const shownList = ai ? [{ id: "hello", by: "catalyst", text: WORDS.aiHello }, ...list] : list;
  // Only new messages are added, so a screen reader hears just those and a poll never wipes a
  // selection. The whole list is drawn again only when its front moved (the 501st pushed the 1st out).
  const shown = thread.lastElementChild?.dataset.id;
  const from = shownList.findIndex((m) => m.id === shown) + 1;
  if (from && thread.children.length === from) thread.append(...shownList.slice(from).map(item));
  else thread.replaceChildren(...shownList.map(item));
  // Catalyst's cards follow the plan: approved or declined ones go, the rest show their latest status.
  for (const box of thread.querySelectorAll(".msg__cards")) {
    const cards = api.cards(box.dataset.ids.split(" "));
    if (box.textContent !== cards.map((card) => card.textContent).join("")) box.replaceChildren(...cards);
  }
  const added = Boolean(last) && last.id !== shown;
  if (isOpen() && last) {
    localStorage.setItem(seenKey(), last.id);
    if (atBottom || (added && last.by === me)) thread.scrollTop = thread.scrollHeight; // your own new one
  }
  $("chatGrab").classList.toggle("unread", unread(list, localStorage.getItem(seenKey()), me));
}
