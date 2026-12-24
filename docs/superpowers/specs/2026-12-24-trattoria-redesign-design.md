# Date Night Planner: the trattoria redesign

Date: 2026-12-24 · Status: approved by the owner (2026-12-24). Amended the same day by Plan 3's draft:
names in the links, how the chat sheet opens, one send at a time

This amends the v2 spec (`2026-12-23-date-night-planner-v2-design.md`). Where the two differ, this
one wins. Section 9 lists exactly what it replaces.

## 1. Why

Plans 1 and 2 built the server and the page core. The owner's feedback on the result: it should feel
like **an itinerary tracker with a chatbot to plan it with AI**, and it should look **modern and
romantic, like the owner's earlier invitation** (`our-italian-evening-ok`). The navy v1 look felt
classic.

Decisions, in the order they were made:

1. **Layout B:** the itinerary is the main screen, and the chat is a sheet pulled up from the bottom.
   (Rejected: chat first; two tabs.)
2. **One look:** the candlelit trattoria from the earlier invite, for every plan.
3. **The scene:** her opening uses the full animated scene. Every other screen sits on the same room,
   dimmed and blurred.
4. **Restyle in place:** keep the tested logic and the element IDs, replace the styles and the markup
   around them, then add the chat sheet. (Rejected: a rewrite around the chat; a framework.)
5. **Chemistry only, said romantically, throughout:** there is no theme or words choice. One word
   set runs from her first screen to the finale (section 4).

**Not in this redesign:** Catalyst itself (it needs the Codex login and spikes S1/S3 first), On my
way, the route and calendar links, the README. See section 8.

## 2. The look

**Source.** The scene comes from `our-italian-evening-ok` (`index.html`, `css/style.css`). The markup
and CSS are copied in, not linked: that repo is private.

- **Scene:** `#scene` with the room, the window (street, stars, buildings, the Vespa), the string
  lights, the table (dish with steam, red and white bottles, two glasses, the flask vase with a
  flower, the candle with its flame and glow) and the floating motes.
- **Palette:** background `#1a0d0a`, cream `#f7ead7`, amber `#ffd27a`, wine `#9a313a` → `#5e1a20`, the
  Yes gradient `#ffd98a` → `#f0a94e`.
- **Fonts:** Playfair Display for titles, Cormorant Garamond for the romantic lines, and DM Sans for
  buttons, labels and chat text. All from Google Fonts, which the CSP already allows.
- **Now Playing pill:** the invite's vinyl pill with the equalizer, at the top. It replaces the mute
  button and keeps its `#mute` id. Tapping it mutes or plays.
- **The dim backdrop:** the class `dim` on `<body>` blurs the scene (`blur(2.5px)`), darkens it
  (`brightness(.42)`) and hides the Vespa and the motes. It's on every screen except her opening and
  sign-in. The string lights are redrawn crisp along the top, so the room still glows.
- **Glass cards:** translucent dark cards (`rgba(30,14,9,.55–.6)`, `backdrop-filter: blur(10px)`)
  with a thin cream border.
- **The candle timeline:** a thin amber line down the left with a candle dot per stop:

  | State | Dot | Card |
  |---|---|---|
  | Agreed | lit, with a glow | plain glass |
  | Waiting for a yes, or new | an amber ring | amber border and the status pill |
  | Night: done | lit | its yield shown |
  | Night: now | bigger, glowing | amber border and glow, the yield buttons |
  | Night: next | a ring, the card dimmed | "Unlocks next" |

- **Reduced motion:** the invite's `prefers-reduced-motion` rules stay, so the scene is still.
- **Width:** built for phones. On a wide screen the page keeps a phone-width column in the middle,
  with the scene filling the window.

The reference mockups (phone size) were approved in the browser on 2026-12-24. They're in
`docs/superpowers/specs/mockups-2026-12-24/`: serve that folder (`python3 -m http.server`) and open
each `.html` at 300 × 640. `build.py` regenerates them; `ui.css` has the overlay styles to reuse.
Their names, stops and Catalyst lines are placeholders.

## 3. Screens

Same fields and flows as Plan 2, restyled. IDs the code and tests use don't change.

1. **Her opening** (full scene): the eyebrow, the headline, the intro, then **Yes, let's react 🍷**
   above **I can't**, stacked with a gap. "I can't" still dodges and changes its words (section 4).
   Yes starts the song, then sign-in.
2. **Sign in** (full scene): the heading and line over the window, then a glass card with the phone
   field, the Turnstile widget and **Sign in**.
3. **New plan** (you, dim): one scrolling glass card: title, date and area side by side, about us,
   your name and their name, your phone and their phone, the owner key, **Create the plan**. There's
   no theme or words field.
4. **Plan created** (dim): her link with **Send it to <name> ↗** (the share sheet), your link with
   **Copy**, then **Open the plan →**.
5. **The plan** (dim): the date and area eyebrow, the title, the waiting line, the candle timeline
   with each stop's status and buttons, then **+ Add a stop**, **Tell <name> ↗**, **Start the
   reaction ▶**, and Delete for the host. The chat sheet peeks at the bottom.
6. **Add or change a stop, Edit the details:** still `<dialog>` elements, so focus, Escape and the
   message-on-top fix keep working. They're styled as sheets sliding up from the bottom, over the
   timeline.
7. **The chat sheet:** section 5.
8. **The night** (dim): the same timeline as a tracker (section 2's night states). Back and Start
   over stay. The finale shows The Product and the Lab report on a glass card. The chat sheet peeks
   at the bottom here too.
9. **Messages** ("Plan not found", "You're signed out"): a glass card on the dim room.

## 4. Words

One `WORDS` object in `js/config.js`. Names come from the plan: below, Ana is her and Sam is you.
Before sign-in the page can't read the plan, so her opening and the sign-in take the names from the
link (section 6); a link without them says "for you" and "One last step".

| Where | Words |
|---|---|
| Her opening | eyebrow "for Ana, from Sam" · headline "We have chemistry. *Let's run the experiment.*" · intro "An evening has been planned. You're the missing reagent." · **Yes, let's react 🍷** |
| "I can't", as it dodges | "I can't" → "activation energy too high…" → "needs a catalyst…" → "fine, ΔG < 0. Yes." |
| Sign in | eyebrow "One last step, Ana" · heading "Let's confirm the bond." · line "The number this plan was made with. You stay signed in on this phone." |
| New plan | eyebrow "New plan" · heading "Design the experiment" · line "You each get your own link. Every change waits for the other's yes." |
| Plan created | eyebrow "The reaction is set 🥂" · the share text "I think we have chemistry. I planned us a night 💌 Open it here: <link>" |
| The plan | "⏳ 1 change waiting for your yes" (plural "changes") · no stops: "An empty flask. Add the first stop." · **Start the reaction ▶** |
| Chat | header "✨ Catalyst reads this chat · Pause" (only once Catalyst is on) · input "Message Ana…" (with Catalyst: "Message Ana or ask Catalyst…") · Catalyst's first line: "Hi, I'm Catalyst. I don't take part in the reaction, I just help it along." |
| On my way (later) | WhatsApp text "On my way, closing the distance 📍" |
| The night | eyebrow "Tonight · step 2 of 3" · rating label "Yield", values 20–100 % · next stop "Unlocks next" · winner "The Product" · scoreboard "Lab report" · finale "Reaction complete." with "Irreversible, I hope. 💛" |

**The rule:** buttons that change the plan stay plain, so nobody mis-taps: ✓ Approve, ✎ Change it,
✗ Decline, Undo, Propose, Sign in, Copy, Cancel. Errors stay plain too. The chemistry lives in the
headings, the small lines, Catalyst's voice and the night.

## 5. The chat sheet

It replaces the v2 spec's Plan and Chat tabs. The timeline is always the main screen.

**States**

- **Peek (closed):** the grab handle, the latest message (one line, the sender's name first) and the
  input. A small amber dot on the handle when there's a message since you last opened the sheet that
  isn't yours.
- **Open:** tap the peek, drag the handle up, or focus the input. The sheet fills the screen up to
  the Now Playing pill and scrolls to the newest message. Tapping the peek or the handle opens it
  without the keyboard; focusing the input opens it with the keyboard. Drag the handle down, tap the dimmed
  timeline above it, or press Escape to close.

**Inside**

- The thread: your messages on the right in cream; hers on the left; Catalyst's in amber with its
  name; system lines small and centred.
- All message text is set with `textContent`. Links in messages aren't made clickable.
- The input sends on Enter and on the send button. Shift+Enter adds a line break.
- When Catalyst exists (Plan 4): proposal cards inline with the same buttons as the timeline (the
  same proposals, so approving in either place is one action), the header with Pause, the ✨ ask
  button, the **Suggest a plan** and **Tidy my plan** chips, and **Ask in ChatGPT instead** when
  Catalyst is unavailable. Until then none of these show.

**Unread.** The id of the newest message you've seen is kept in `localStorage` under
`dnp:<planId>:seen`. Opening the sheet sets it to the newest message.

**Sync.** One timer, using the existing `GET ?since=`:

- every 3 s while the sheet is open;
- every 30 s while it's closed;
- none while the page is hidden; a fetch straight away when it's visible again;
- a fetch straight away after you send.

**Sending.** Each message gets a `clientId` (16 random URL-safe characters) when it's written. A
failed send keeps the text in the input with a toast, and a retry reuses the same `clientId`, so a
message that did arrive isn't posted twice (security review finding 13). Only one send runs at a
time: Enter while one is in flight does nothing, and anything typed meanwhile stays in the box.

## 6. Code changes

**`index.html`**

- The `<style>` block is replaced: the invite's scene CSS, the glass cards, the timeline, the sheets.
- New markup: the scene, the top string lights, the Now Playing pill (`#mute`), the chat sheet.
- The theme `<select>` is removed from the new-plan form. The form pairs the date and area, the two
  names and the two phones, with one line under the phones about the country code.
- `show(screen)` in `ui.js` sets `body.dim` for every screen but `ask` and `login`.

**Page modules**

- `config.js`: `THEMES` and `themeOf` become one `WORDS` object (section 4).
- `lib.js`: `planLinks` drops the theme and the `t=` part, and adds the names for the screens
  before sign-in: `to` (whose link it is) on both, and `from` (the host) on hers. They're page hints
  only, like `h=1`: the key alone decides the role, and a changed name only changes that phone's own
  screen. `parseHash` returns `{planId, key, to, from, host, bad}` (names cut to 40 characters). A
  link that still has `t=` works: the extra part is ignored.
- `ask.js`, `plan.js`, `night.js`: read `WORDS`; `plan.js` and `night.js` draw the candle timeline.
  The status, ordering and scoring logic in `lib.js` and `rules.js` is reused unchanged.
- `newplan.js`: no theme in the request.
- New `chat.js`: the sheet (states, rendering, send, unread) and the poll timer, which moves out of
  `plan.js`.

**Server**

- `POST /api/plans`: the `theme` field is removed from the body, from `validate.js` and from the
  stored plan. A body that still sends `theme` is accepted and the field ignored.
- `POST /api/plans/:id/messages` (session) is built, without Catalyst:
  - Body `{text, clientId, ask?}`.
  - `text`: `validate.text(text, "text", 1000, {required: true, newlines: true})`.
  - `clientId`: required, `/^[A-Za-z0-9_-]{8,40}$/`, else `400 {field: "clientId"}`.
  - `ask`: accepted and ignored until Plan 4.
  - Stores `{id, by: role, text, at, proposalIds: [], clientId}` and keeps the last 500. `version`
    goes up by one.
  - If a message from the same role with the same `clientId` is among the stored ones, nothing is
    added and the current `{version}` is returned.
  - Returns `{version}`. It's under the existing per-IP limit of 120 requests a minute.
- The plan view returns `messages` as stored.

## 7. Testing

**Unit (`node --test`)**

- Links: `planLinks` and `parseHash` without a theme; an old link with `t=` still parses.
- Create: works without `theme`, and ignores one if sent.
- Messages: no session → 401; empty, or only whitespace → 400 `text`; 1,001 characters → 400;
  control characters removed, line breaks kept; a bad `clientId` → 400; the same `clientId` twice →
  one message; the 501st message pushes out the first; `version` goes up by one.

**Browser (`npm run e2e`)**

- The existing flows, with the new words and without the theme picker.
- You send a message, and her browser shows it within one poll.
- The unread dot shows on her side while her sheet is closed, and clears when she opens it.
- `<img src=x onerror=alert(1)>` sent as a message shows as text, and no dialog opens.
- The sheet opens on tap and on focus, and closes on Escape.
- The opening's Yes and I can't buttons don't overlap (their boxes don't intersect).

**Attacker checks (`worker/test/attack.sh`)**

- Message with no session → 401; 1,001 characters → 400; HTML is stored and returned as plain text;
  more than 120 requests a minute from one IP → 429.

**Looks**

- Screenshots of every screen at an iPhone's size (390 × 844), compared with the approved mockups.
- The owner does one pass on an iPhone before go-live.

## 8. Build order

Replaces the v2 spec's phases 3 and 4.

- **Plan 3 (next):** this redesign: the look, the words, the chat sheet, people chat, the messages
  endpoint, theme removal. It runs and is tested locally.
- **Plan 4:** Catalyst: triggers, KeeperDO, reply checks, caps, Pause, the ChatGPT fallback,
  proposal cards in the chat. Built and tested locally against a fake Codex; the Codex login and
  spikes S1/S3 follow on the live Worker (D21).
- **Plan 5:** On my way, the route and calendar links, the README, and the two-phone walkthrough.
- **Go-live** (Plan 2 Task 7) still needs the Cloudflare deploy (Plan 1 Task 15) and the owner's OK.
  It can follow Plan 3.

## 9. What this replaces in the v2 spec

- §1, §7 and §9: the `classic` theme, the theme picker and the Plan/Chat tabs.
- §4: `theme` in the plan.
- §6: `theme` in the create body; the messages row's body (now with `clientId`).
- §7 Sync: the tab-based polling (now section 5's sheet-based timer).
- §9: the chemistry colours (Bunsen blue, phenolphthalein pink, the lab-bench background) and the
  periodic-table tiles. The candle timeline replaces the tiles.
- §12: build phases 3 and 4.
