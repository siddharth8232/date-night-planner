// Settings. On http://localhost:8000 the page talks to `wrangler dev` and uses Turnstile's
// always-pass test site key. The live values are filled in when the Worker is deployed.
const local = location.hostname === "localhost";
export const API = local ? "http://localhost:8787" : "https://date-night.date-night-worker.workers.dev";
export const TURNSTILE_SITE_KEY = local ? "1x00000000000000000000AA" : "0x4AAAAAAG_L-2qUtTGGq2ic";

// The words (redesign spec §4): one set for every plan, chemistry said romantically. Only the words
// the code sets are here; the fixed ones are in index.html. Strings are ours, so the headline may use
// <em>; names go in with textContent. Scores are stored as 1–5; rateValues and score are how they show.
export const WORDS = {
  askEyebrow: (to, from) => (to && from ? `for ${to}, from ${from}` : "for you"),
  headline: "We have chemistry. <em>Let's run the experiment.</em>",
  intro: "An evening has been planned. You're the missing reagent.",
  yes: "Yes, let's react 🍷",
  excuses: ["I can't", "activation energy too high…", "needs a catalyst…", "fine, ΔG < 0. Yes."],
  loginEyebrow: (to) => (to ? `One last step, ${to}` : "One last step"),
  invite: (link) => `I think we have chemistry. I planned us a night 💌 Open it here: ${link}`,
  waiting: (n) => `⏳ ${n} change${n === 1 ? "" : "s"} waiting for your yes`,
  aiName: "Catalyst",
  aiHello: "Hi, I'm Catalyst. I don't take part in the reaction, I just help it along.",
  aiReads: "✨ Catalyst reads this chat",
  aiPaused: "✨ Catalyst is paused",
  askChatGPT: "Ask in ChatGPT instead",
  checkPlace: "⚠ Check this place: nobody has looked it up yet",
  messageTo: (name, ai) => (ai ? `Message ${name} or ask Catalyst…` : `Message ${name}…`),
  noMessages: "No messages yet.",
  startNight: "Start the reaction ▶",
  backToNight: "Back to the night ▶",
  route: "🗺 Route",
  gcal: "📅 Google Calendar",
  ics: "📅 iPhone Calendar",
  onMyWay: "📍 On my way",
  track: (name) => `Track ${name} live →`,
  wayTo: (name) => `Share live location with ${name} on WhatsApp`,
  wayShared: (name) => `${name} can follow you now.`,
  step: (i, n) => (i < n ? `Tonight · step ${i + 1} of ${n}` : "Tonight · the finale"),
  done: "✓ Done",
  late: "⏱ Late",
  lateBy: (m) => `+${m} min`,
  skip: "⏭ Skip",
  walk: "🧭 Walk",
  undo: "Undo",
  doneBy: (time, name) => `✓ done ${time} · ${name}`,
  skippedBy: (name) => `⏭ skipped · ${name}`,
  behind: (m, name, time) => `⏱ Running ${m} min behind · ${name}, ${time}`,
  theyScored: (name) => `${name} scored it ✓`,
  startOverAsk: "Start the night over for both of you?",
  rateLabel: "Yield",
  rateValues: [20, 40, 60, 80, 100],
  score: (n) => `${n * 20}%`,
  winner: "The Product",
  board: "Lab report",
  finale: "Reaction complete.",
  both: (mine, name, theirs) => `You ${mine} · ${name} ${theirs}`,
  best: (mine, name, theirs) => `You ${mine} · ${name} ${theirs}, the best of the night.`,
  tie: "A dead heat, which means we have to do this again.",
};
