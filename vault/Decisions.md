---
tags: [decision, adr]
---
# Decisions (ADR)

All made in brainstorming with the owner on 2026-12-23. Details are in the spec.

## D1. A personal project
No ticket tracker or team process; this vault is the project record.

## D2. One shared plan on the server, not the plan inside the link
- **Context:** the plan-in-link idea (option A) was chosen first, then both people needed to edit and
  approve.
- **Decision:** a Cloudflare Worker with one Durable Object per plan.
- **Consequence:** one link forever, and nothing gets corrupted by two people saving at once. It needs
  a Cloudflare account.

## D3. The page stays on GitHub Pages
The owner asked for "GitHub only". The AI token can't go in a public page, so the Worker is the
smallest addition.

## D4. Phone number as the login
- **Context:** the owner chose it over a passcode or SMS codes.
- **Safeguards:** the 128-bit link, Turnstile, a per-plan lockout, per-IP limits, a 90-day session.
- **Accepted:** link + number = access.

## D5. Both numbers stored readable (not hashed)
The WhatsApp "On my way" link needs the other person's real number.

## D6. A change needs a yes from every person who didn't propose it
Host → guest, guest → host, Catalyst → both. One pending change per stop.

## D7. The AI is a third organiser, "always in the conversation"
- **Decision:** Catalyst reads every message and speaks only when useful, after 8 s of quiet.
- **Limits:** 100 checks per plan per day, 30 asks per person per day, a notice in the chat header,
  and Pause for an hour.

## D8. The AI runs on the owner's $20 ChatGPT/Codex login
- **Decision:** a separate `CODEX_HOME` login chain, held only by KeeperDO.
- **Accepted:** OpenAI's terms and the risk to the owner's account. Fallback: "Ask in ChatGPT instead".

## D9. Live location is handed off, not built in
WhatsApp live location and pasted Google Maps share links. In-page GPS stops when an iPhone locks.

## D10. Song: "Scenes from an Italian Restaurant" as `assets/song.mp3`
Copied from the owner's earlier project `our-italian-evening-ok` (owner's call, 2026-12-23; it
replaced the YouTube player). Played by `<audio>`, starting on the Yes or Start-the-night tap.

## D11. Repo `siddharth8232/date-night-planner`
Pushes use `GH_TOKEN=$(gh auth token --user siddharth8232)` per command, and never `gh auth switch`
(the active account is a work one).

## D12. Approval per stop, stops sorted by time
There's no drag-to-reorder: changing a time moves the stop.

## D13. Security review fixes are part of phase 2
Turnstile on login, IP block and rate limits, a log line per request (never bodies), exact Origin, no
phone numbers sent to Codex, link hostnames shown. See
`docs/superpowers/specs/2026-12-23-date-night-planner-v2-security-review.md`.

## D14. The page is ES modules in `js/`, and links carry page-only hints
No build step, one module per screen, and the page reuses `worker/src/rules.js`. Links add `&t=` (the
theme, for the ask before sign-in) and, for the host, `&h=1` (skip the ask). The server ignores both.
After sign-in the key is removed from the address bar.

## D15. The trattoria redesign (2026-12-24)
The owner found Plan 2's navy look too classic. Every plan now gets the candlelit trattoria from the
earlier invite: the full scene for her opening and sign-in, the same room dimmed and blurred behind
every other screen. Spec: `docs/superpowers/specs/2026-12-24-trattoria-redesign-design.md`.

## D16. Layout B: itinerary first, chat in a sheet
The candle timeline is the main screen; the chat peeks from the bottom and pulls up. Rejected: chat
first, and two tabs.

## D17. Chemistry only, said romantically
No theme or words choice. One word set from the opening to the finale. Buttons that change the plan
stay plain; the chemistry lives in headings, small lines, Catalyst and the night. The `theme` field,
the picker and the `t=` link part go away.

## D18. Restyle in place, people chat before Catalyst
Plan 3 keeps the tested logic and IDs, replaces the styles and markup, and adds the chat sheet with
chat between the two people (with `clientId` de-duplication). Catalyst follows in Plan 4, after the
Codex login and spikes S1/S3.

## D19. Links carry the display names (Plan 3)
The opening and sign-in show names before anyone has signed in, so the links carry them as page-only
hints: the guest's link adds `to=<guest>&from=<host>`, the host's `to=<host>&h=1`. Names are cut to 40
characters, cleaned like the server's names, and shown as text. The server ignores them, as it
ignores `h`; old links with `t=` still work. Accepted: anyone can craft a link that shows about 80
characters of their own text on the opening; sign-in still goes to the real server, which refuses an
unknown plan.

## D20. CORS preflights don't count toward the rate limit (Plan 3 review)
A preflight gets a fixed 204 with no data, after the IP block and the Origin check, so limiting it
protects nothing. Counting it halved the budget two people on one Wi-Fi share: the browser sends a new
one for every poll whose `?since=` changed. The flood check in `attack.sh` runs locally only: live,
the limiter answers about one request at a time, so a flood just times out.

## D21. Catalyst is built against a fake Codex, then loaded live (Plan 4)
Refresh tokens rotate, so only one place may ever hold the Codex login: the live Worker. Locally
(`ALLOWED_ORIGIN` is `localhost`) the Worker sends Codex and refresh calls only to a fake at
`127.0.0.1:8788`, with no setting to change it, and the browser test runs that fake. So Plan 4 is
built and tested before the login exists; the owner loads it afterwards with
`worker/scripts/seed-codex.sh`, then runs spikes S1 (a real ask; web search) and S3 (a refresh).

## D22. The page never stores the owner key
`siddharth8232.github.io` also serves the owner's other Pages sites, and they share one
`localStorage`, so a key kept there could be read by any of them. The New plan form asks for the key
every time; the password manager fills it. Sessions still live in `localStorage`: they open one plan,
not the whole site.

## D23. The night is shared on the Worker (Plan 5)
The owner asked to track the itinerary on the night, with Catalyst suggesting from the updates. The
night is one state in the plan (`plan.night`), the same on both phones, sent through one
`POST /night` endpoint. Done, Late and Skip need no approval; moving a later stop's time is still a
proposal. (Rejected: updates as chat lines with per-phone progress, because the phones could
disagree.) Spec: `docs/superpowers/specs/2026-12-24-plan-5-night-tracker-design.md`.

## D24. Each person scores privately; the finale reveals both (Plan 5)
Scores live on the Worker, and the view strips the other person's until the night ends. Catalyst
never sees scores. The finale shows both side by side and the stop you both loved most.

## D25. Catalyst speaks up by itself after Late or Skip, not Done (Plan 5)
About 1–4 Codex calls a night. The tap sets a cue ("Ana tapped Late: 20 min behind at Bookshop") that
becomes the check's trigger; the daily cap, the 8 s delay and Pause still apply.

## D26. The credit: a signature footer plus end credits (Plan 5)
"Designed & built by Siddharth Gupta", with Portfolio and GitHub links, under the plan, the New plan
form and the finale; and film-style end credits on the finale. Kept off the opening ask, sign-in and
the night timeline, so it never sits on her moments.
