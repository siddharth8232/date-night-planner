import { fieldText, hostOf } from "./lib.js";

// Small DOM helpers. Person and AI text only ever goes in as text nodes, never as HTML (spec §7).
export const $ = (id) => document.getElementById(id);

// el("p", { class: "x", onclick: fn }, "text", childNode, [more]): strings become text nodes.
export function el(tag, attrs = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === false || v == null) continue;
    if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v === true ? "" : v);
  }
  n.append(...kids.flat().filter(Boolean));
  return n;
}

const SCREENS = ["newPlan", "links", "ask", "login", "message", "plan", "night"];
// The scene is in full view on the ask and sign-in, and dimmed behind every other screen (redesign §2).
export function show(id) {
  for (const s of SCREENS) $(s).hidden = s !== id;
  const full = id === "ask" || id === "login";
  document.body.classList.toggle("dim", !full);
  // The signature (Plan 5 spec §3): hidden until the first screen, so it never flashes at the top, and off
  // her moments: the ask, sign-in and the night (the finale's end credits sign it instead).
  $("foot").hidden = full || id === "night";
  $("chat").hidden = id !== "plan" && id !== "night"; // the chat sheet peeks under the plan and the night
  if ($("chat").hidden) {
    $("chat").classList.remove("open");
    covered(false);
  }
  window.scrollTo({ top: 0 });
}

// While the chat sheet is open, the page behind it is dimmed and can't be tapped or tabbed into.
export function covered(on) {
  document.querySelector(".wrap").inert = on;
  $("foot").inert = on;
}

// A full-screen message, e.g. "This plan doesn't exist or was deleted".
export function message(title, text) {
  $("messageTitle").textContent = title;
  $("messageText").textContent = text;
  show("message");
}

// The toast stays rendered (empty when hidden), so its role=status announces each message.
// An open modal dialog is in the top layer, above any z-index, so the toast goes inside it.
let toastTimer;
export function toast(text) {
  const t = $("toast");
  (document.querySelector("dialog[open]") || document.body).append(t);
  t.textContent = text;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.textContent = ""), 4000);
}

// A field error from the server's { field } goes next to that field, which gets the focus;
// unknown fields become a toast.
export function fieldError(form, field, text = fieldText(field)) {
  const box = form.querySelector(`[data-field="${CSS.escape(field)}"]`);
  if (!box) return toast(text);
  box.querySelector(".err").textContent = text;
  box.querySelector("input, select, textarea").focus();
}
export const clearErrors = (form) => form.querySelectorAll(".err").forEach((e) => (e.textContent = ""));

// An outside link: opens in a new tab and shows the site it really goes to (spec §9).
// Anything that isn't https is shown as plain text, never as a link.
export function outLink(url, label) {
  const host = hostOf(url);
  if (!host) return el("span", {}, label);
  return el("a", { href: url, target: "_blank", rel: "noopener noreferrer", class: "out" }, `${label} · ${host}`);
}

// The clipboard, or a box to copy from where the page isn't allowed to write it.
export async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast("Copied.");
  } catch {
    prompt("Copy this:", text);
  }
}

// The share sheet, or copy as a fallback.
export async function share(text) {
  if (navigator.share) {
    try {
      await navigator.share({ text });
      return;
    } catch (e) {
      if (e.name === "AbortError") return;
    }
  }
  await copy(text);
}

// The song (spec §9). play() must run inside the tap handler, before any await, or iPhone blocks it.
// The Now Playing pill is the mute button; its vinyl and equalizer move only while the song is heard.
export function playSong() {
  const song = $("song");
  const mute = $("mute");
  const label = () => {
    mute.querySelector(".np-icon").textContent = song.muted ? "🔇" : "🔊";
    mute.setAttribute("aria-label", song.muted ? "Unmute the song" : "Mute the song");
  };
  song.onplaying = song.onpause = song.onvolumechange = () =>
    document.body.classList.toggle("playing", !song.paused && !song.muted);
  song.muted = false;
  label();
  song.play().then(() => (mute.hidden = false)).catch(() => {});
  mute.onclick = () => {
    song.muted = !song.muted;
    label();
    if (!song.muted) song.play().catch(() => {});
  };
}
