---
tags: [overview]
---
# Project Overview

**What:** a date planner that two people build together. It started as v1, a single-file invite with
a playful yes/no ask, stops that unlock one by one, and ratings. v2 adds shared planning, approvals,
an AI organiser, a chemistry theme for a chemistry researcher, live-location hand-off and a
background song.

**Who:**
- The owner (the repo and Cloudflare account holder) is also the **host** of their own plans.
- The date is the **guest**.
- **Catalyst** is the AI, acting as a third organiser.

**In v2:**
- shared plan with per-stop proposals (Approve / Change it / Decline / Undo);
- phone-number login, kept for 90 days;
- the itinerary as a candle timeline, with the chat in a sheet below it and Catalyst always in the
  conversation;
- Maps, route and calendar links;
- 📍 On my way (WhatsApp and Google Maps);
- one candlelit trattoria look, with chemistry said romantically throughout;
- the song (`assets/song.mp3`);
- Delete plan.

**Not in v2:** push notifications, in-page GPS, SMS codes, more than two people, secret stops,
auto-delete, v1's "Last time" card and "Copy my answer". See the spec's §1.

**Status:** design only. See [[Home]] for the dated status and [[Refinement Log]] for the roadmap.
Why each choice was made: [[Decisions]].
