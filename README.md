# Date Night Planner

A shared plan for one evening, made by two people and an AI. One of you starts the plan and sends the
other a link. You both add and change the stops, and every change waits for the other person's yes. A
third member, **✨ Catalyst**, reads the chat, suggests places and times, and its ideas need both yeses
too. On the night, you both track the evening as it happens, and the finale reveals how you each
scored it.

It's a static page (GitHub Pages) and a small Cloudflare Worker, both on free plans. No build step,
no framework.

---

## What it does

- **The ask.** The person you invite opens their link to a candlelit trattoria scene and a question.
  "I can't" dodges three times while "Yes" grows, then gives in.
- **Signing in.** Each of you has your own link. The first time, you type your own phone number;
  after that the phone stays signed in for 90 days. Nothing is sent by text message.
- **The plan.** Details and stops, each with a Google Maps link. Either of you proposes an addition,
  a change or a removal; the other approves or declines it. Nothing changes until both agree.
- **The chat.** One thread for the two of you and Catalyst, in a sheet at the bottom of the plan.
- **Catalyst.** It answers when you ask (✨), and also speaks up by itself when something in the
  plan or the chat calls for it. Its ideas arrive as cards that you both approve. It can be paused,
  and the planner works without it.
- **Links.** The whole route in Google Maps, Google Calendar, and an `.ics` file for iPhone Calendar.
- **📍 On my way.** On the day, share your live location on WhatsApp, or paste a Google Maps live
  link so the other person can tap **Track <name> live →**.
- **The night.** Either of you taps **✓ Done**, **⏱ Late** (+10, +20 or +30 min) or **⏭ Skip** at
  the current stop, and both phones show it. After a Late or a Skip, Catalyst suggests new times or
  a replacement that's open now, and you both approve it.
- **The finale.** You each score the stops on your own phone, without seeing the other's scores. The
  end of the night reveals both, and the stop you both loved most.

---

## Run it on your computer

You need Node 22 or later and Python 3.

```sh
cd worker
npm ci
cp .dev.vars.example .dev.vars      # test values only
npx wrangler dev --port 8787
```

In a second terminal, from the repo root:

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open <http://localhost:8000>. The New plan form asks for the owner key: use the `OWNER_KEY` from
`worker/.dev.vars`. On `localhost` the page uses Cloudflare Turnstile's always-pass test key, and
Catalyst stays hidden, because a local Worker never talks to OpenAI.

Tests:

```sh
cd worker
npm test          # unit tests
npm run e2e       # two browsers in Chrome against wrangler dev; ports 8000, 8787 and 8788 must be free
```

---

## Deploy your own

1. **Fork this repo** and turn on GitHub Pages for `main` (Settings → Pages).
2. **Create a Turnstile widget** in the Cloudflare dashboard (Turnstile → Add widget), with your
   Pages hostname (for example `you.github.io`) and the **Invisible** mode.
3. **Point the Worker at your page.** In `worker/wrangler.toml`, set `ALLOWED_ORIGIN` to your Pages
   origin, for example `https://you.github.io`.
4. **Deploy the Worker** and set its three secrets:

   ```sh
   cd worker
   npm ci
   npx wrangler login
   npx wrangler deploy
   (umask 077; openssl rand -base64 32 | tr -d '\n' > ~/.dnp-owner-key)
   npx wrangler secret put OWNER_KEY < ~/.dnp-owner-key
   openssl rand -base64 32 | tr -d '\n' | npx wrangler secret put SESSION_SECRET
   npx wrangler secret put TURNSTILE_SECRET     # paste the widget's secret key
   ```

   Keep the owner key in your password manager: only the person with it can start a plan.
5. **Point the page at your Worker.** In `js/config.js`, set `API` to the address the deploy printed
   and `TURNSTILE_SITE_KEY` to the widget's site key. Put the same Worker address in the `connect-src`
   of the Content-Security-Policy `<meta>` at the top of `index.html`, or the page can't reach it.
   Commit and push.

Then open your Pages address, start a plan with the owner key, and send the other person their link.

### Catalyst (optional)

Catalyst uses the Codex login of a ChatGPT plan. To turn it on, sign in once and load the login into
the Worker:

```sh
mkdir -m700 ~/.codex-datenight && CODEX_HOME=~/.codex-datenight codex login
BASE=https://<your-worker>.workers.dev ORIGIN=https://you.github.io bash worker/scripts/seed-codex.sh
rm -rf ~/.codex-datenight
```

Delete the folder straight away: the Worker refreshes the login itself, and a second copy refreshing
it too would end it. `CODEX_MODEL` and `CODEX_WEB_SEARCH` in `wrangler.toml` choose the model and
whether it may look places up. When Catalyst checks, the plan and the last 20 messages go to OpenAI.

### Make it yours

- **The words** are in `js/config.js` (`WORDS`), written as chemistry said romantically. Change them
  to suit the person you're inviting.
- **The song** is `assets/song.mp3`, played after the "Yes". Replace it with your own.

---

## Credits

Designed and built by **Siddharth Gupta** ·
[Portfolio](https://siddharth8232.github.io/html-portfolio/) ·
[GitHub](https://github.com/siddharth8232/date-night-planner)

## Licence

[MIT](LICENSE). Use it, change it, send it to someone.
