# Date Night Planner

A single-file, interactive date invite and itinerary. You fill in the plan, send a
link, and they get a playful "yes / no" ask, a route of stops that unlock one at a
time, a 1–5 score at each stop you choose, a scoreboard at the end, and an
optional **Apple Wallet / Google Wallet ticket** for the evening.

No build step, no framework, no dependencies: one `index.html` you edit and host
anywhere, including GitHub Pages for free.

**Good for:** date ideas, food crawls ("find the best dumpling in town"), bar or
bookshop hops, anniversary surprises, birthday plans, or any outing where the
plan itself is part of the fun.

---

## Demo: what they see

1. **The ask.** A headline (personalised with their name if you set one), a short
   pitch for the evening, and the full plan as a timeline. There's an optional
   "Last time" card if this is a sequel to an earlier outing.
2. **Yes / I can't.** "I can't" dodges away three times while "Yes" grows, then
   gives up and turns into a yes.
3. **The stops.** A vertical route. Only the current stop is open; the rest are
   locked until you get there. Each stop has a time, a place, an address, your
   notes, and a button to move on. Stops marked `rate: true` ask for a 1–5 score
   before the next one unlocks.
4. **Going back.** A Back button on every stop, tap any finished stop to reopen
   it, "Back to the plan" at the top. Scores are kept.
5. **The finale.** The winner of the night, a scoreboard (including last time's
   score if you set one), a closing question, and a **Copy my answer** button
   that puts your pre-written reply on their clipboard so they can paste it back
   to you.
6. **Saved progress.** They can close the page mid-evening and pick up where they
   left off. "Start over" clears it.

Open `index.html` in a browser to see it with placeholder text.

---

## Setup

```sh
git clone https://github.com/<your-username>/date-night-planner.git
cd date-night-planner
python3 -m http.server 8000      # then open http://localhost:8000
# or: npx serve .
```

You can also just double-click `index.html`. Progress saving may not work from
`file://` in some browsers, but everything else will.

The only network request is Google Fonts (Fraunces + Archivo). Offline, the page
falls back to Georgia / Helvetica.

---

## Customise it

Everything you need to change is at the top of the `<script>` in `index.html`:
the `CONFIG` object and the `STOPS` array. Text fields accept simple HTML:
`<em>…</em>` highlights a phrase in yellow, `<strong>…</strong>` makes it bold.

### `CONFIG`

| Field | What it does | Example |
|---|---|---|
| `toName` | Their name, added to the headline. Blank keeps it generic. | `"[Their name]"` |
| `eyebrow` | Small label above the headline. | `"Date night · [Theme]"` |
| `headline` | The big line on the first screen. | `"Let's go find <em>the one</em>."` |
| `intro` | One or two lines pitching the evening. | `"[The idea.] <strong>[Day] evening.</strong>"` |
| `dateLine` | Date shown above the stops. | `"[Day, Month DD]"` |
| `area` | Neighbourhood or city, shown next to the date. | `"[Neighbourhood / city]"` |
| `lastTime` | Optional earlier round: `{ name, score, note }`. Shows a "Last time" card and adds it to the scoreboard. `null` hides both. | `{ name:"[Place]", score:3, note:"[How it went]" }` |
| `rateLabel` | Label above the 1–5 buttons. | `"Rate it · 1 to 5"` |
| `finaleTitle` | Closing question. | `"So. [Day]?"` |
| `finaleBody` | Line under the closing question. | `"[Time] at [meeting point]. <strong>Say yes.</strong>"` |
| `answer` | Plain text copied by **Copy my answer**. | `"[Day]. Yes. [Time], [meeting point]."` |
| `signoff` | Small closing line at the bottom. | `"[A closing line.]"` |
| `walletUrl` | Link to your Wallet pass. Blank hides the button. See [Apple Wallet pass](#apple-wallet-pass). | `"https://www.pass2u.net/p/[YOUR-PASS-ID]"` |
| `storageKey` | Where progress is saved in their browser. Change it for each new invite so old progress doesn't carry over. | `"date-night-planner"` |

### `STOPS`

One object per stop, in order. Add or remove as many as you like; the plan, the
route and the "N stops" heading update themselves.

```js
{ time:"[7:00 PM] · Stop one",   // small label above the name
  name:"[Place name]",
  where:"[Address]",
  notes:[                         // one paragraph per string
    "[Why you picked it.]",
    "[What to try.] <em>[A line to set the bar.]</em>"
  ],
  cta:"[On to the next]",         // button text to move on
  rate:true }                     // optional: ask for a 1–5 score first
```

If no stop has `rate: true` and `lastTime` is `null`, the winner and scoreboard
are hidden and the finale is just your closing question.

### Look and feel

- **Colours:** the `:root` block at the top of the `<style>`: `--navy`
  (background), `--sun` (accent), `--sky` (secondary accent), `--muted` (body
  text).
- **Fonts:** swap the Google Fonts `<link>` and the `--display` / `--body`
  variables.
- **Icon:** the steaming-dish `<svg class="mark">` on the first screen. Replace it
  with any inline SVG or an `<img>`.
- **Footer link:** the "View on GitHub" link in `<footer class="foot">` points to
  this template's repo. Point it at your own fork, or delete the footer before you
  send the invite.
- **The dodge:** the `excuses` array in the script holds the labels "I can't"
  cycles through.

---

## Deploy on GitHub Pages

1. Push the repo to GitHub.
2. Go to **Settings → Pages**.
3. Under **Build and deployment**, set **Source** to *Deploy from a branch*,
   **Branch** to `main`, folder `/ (root)`, and save.
4. After a minute your invite is live at
   `https://<your-username>.github.io/<repo-name>/`.

Or with the GitHub CLI:

```sh
gh api -X POST repos/<your-username>/<repo-name>/pages \
  -f 'source[branch]=main' -f 'source[path]=/'
```

> **Privacy:** a GitHub Pages site is public to anyone with the link, and on
> GitHub's free plan the repo has to be public too. Everything in `index.html`
> (names, meeting points, addresses, notes) can be read by anyone who finds it.
> Keep it vague, or use a host with password protection if that matters.
> Unpublish the site when the date is over: **Settings → Pages →
> Unpublish site**, or `gh api -X DELETE repos/<your-username>/<repo-name>/pages`.

Any other static host works the same way: Netlify, Vercel or Cloudflare Pages.
Drop in the folder and `index.html` is the entry point.

---

## Apple Wallet pass

The **Add your ticket to Wallet** button opens whatever URL you put in
`CONFIG.walletUrl`. That URL must point to a Wallet pass. There are two ways to
make one.

### Option A: no code, with Pass2U (recommended)

[Pass2U](https://www.pass2u.net) is a web and mobile tool that builds
**event-ticket passes for both Apple Wallet and Google Wallet** and gives you a
share link. The link opens a page that offers the right wallet for the phone it's
opened on, so the template doesn't need to detect the device.

1. **Design a pass.** On pass2u.net (or in the Pass2U Wallet app), create a new
   pass and pick the **Event Ticket** style. Pass2U's labels change over time, so
   look for the closest match to each step.
2. **Set the look.** Background colour, text colour and label colour. To match
   the template's default theme:
   - background `#0a2544`, rgb(10, 37, 68)
   - value text `#ffffff`
   - labels `#ffd23f`, rgb(255, 210, 63)
3. **Upload images** (PNG, see [image sizes](#image-sizes)): an **icon** (shown
   in notifications and on the lock screen) and a **logo** (top-left of the
   pass).
4. **Fill in the fields.** A ticket layout that works well:

   | Pass area | Label | Value |
   |---|---|---|
   | Logo text | (none) | `[Name of the evening]` |
   | Header | DATE | `[Day, Month DD]` |
   | Primary | ADMIT | `[Their name]` |
   | Secondary | CALL TIME | `[6:00 PM]` |
   | Secondary | MEET AT | `[Meeting point]` |
   | Auxiliary | FEATURE | `[The main event]` |
   | Back of pass | THE PLAN | `[Stop 1 – time]` / `[Stop 2 – time]` / … |
   | Back of pass | NOTE | `[A short note]` |

   Optional extras: a **barcode/QR** (purely decorative here; put any text in
   it), a **relevant date** so the pass appears on the lock screen around the
   start time, and a **location** so it appears when they're near the meeting
   point.
5. **Save and share.** Save or issue the pass, then copy its **share link**. It
   looks like `https://www.pass2u.net/p/[YOUR-PASS-ID]`.
6. **Paste it into the template:**

   ```js
   walletUrl: "https://www.pass2u.net/p/[YOUR-PASS-ID]",
   ```

7. **Test it on a phone.** Open the hosted invite, tap **Add your ticket to
   Wallet**, and check the pass adds. On iPhone, open the link in Safari, not
   inside a messaging app's built-in browser.

### Option B: build and sign your own `.pkpass`

Use this if you want full control and already have an
[Apple Developer Program](https://developer.apple.com/programs/) membership,
which is required to sign passes. Apple's reference:
[Wallet Passes](https://developer.apple.com/documentation/walletpasses).

**1. Get a Pass Type ID and certificate**

- In your Apple Developer account, go to **Certificates, Identifiers & Profiles →
  Identifiers → Pass Type IDs** and register one, e.g.
  `pass.[com.yourdomain].datenight`.
- Create a **Pass Type ID certificate** for it, download it, double-click it to
  add it to Keychain, then export it (certificate + private key) as
  `Certificates.p12`.
- Download Apple's **WWDR intermediate certificate (G4)** from
  [Apple PKI](https://www.apple.com/certificateauthority/).

**2. Make a folder with the pass contents**

```
ticket.pass/
  pass.json
  icon.png    icon@2x.png    icon@3x.png
  logo.png    logo@2x.png    logo@3x.png
```

**3. Write `pass.json`** (event ticket, placeholders only):

```json
{
  "formatVersion": 1,
  "passTypeIdentifier": "pass.[com.yourdomain].datenight",
  "teamIdentifier": "[YOUR_TEAM_ID]",
  "serialNumber": "[unique-id-001]",
  "organizationName": "[Your name or project]",
  "description": "[Ticket for the evening]",
  "logoText": "[Name of the evening]",
  "backgroundColor": "rgb(10, 37, 68)",
  "foregroundColor": "rgb(255, 255, 255)",
  "labelColor": "rgb(255, 210, 63)",
  "relevantDate": "[2030-01-01T18:00:00-05:00]",
  "locations": [{ "latitude": 0.0, "longitude": 0.0, "relevantText": "[You're nearly there]" }],
  "barcodes": [{ "format": "PKBarcodeFormatQR", "message": "[any text]", "messageEncoding": "iso-8859-1" }],
  "eventTicket": {
    "headerFields":    [{ "key": "date",  "label": "DATE",      "value": "[Day, Month DD]" }],
    "primaryFields":   [{ "key": "admit", "label": "ADMIT",     "value": "[Their name]" }],
    "secondaryFields": [{ "key": "time",  "label": "CALL TIME", "value": "[6:00 PM]" },
                        { "key": "meet",  "label": "MEET AT",   "value": "[Meeting point]" }],
    "auxiliaryFields": [{ "key": "feature", "label": "FEATURE", "value": "[The main event]" }],
    "backFields":      [{ "key": "plan",  "label": "THE PLAN",  "value": "[Stop 1 – time]\n[Stop 2 – time]" },
                        { "key": "note",  "label": "NOTE",      "value": "[A short note]" }]
  }
}
```

Required keys: `formatVersion`, `passTypeIdentifier`, `teamIdentifier`,
`serialNumber`, `organizationName` and `description`, plus one style key
(`eventTicket` here). Every field needs a unique `key`. `relevantDate`,
`locations` and `barcodes` are optional. Delete them if you don't need them.

**4. Create `manifest.json`**: the SHA-1 hash of every file in the folder.

```sh
cd ticket.pass
python3 - <<'PY'
import hashlib, json, os
files = [f for f in sorted(os.listdir('.')) if f not in ('manifest.json', 'signature') and not f.startswith('.')]
json.dump({f: hashlib.sha1(open(f, 'rb').read()).hexdigest() for f in files}, open('manifest.json', 'w'), indent=2)
PY
```

**5. Sign the manifest**

```sh
# split the .p12 into a cert and key (OpenSSL 3 may need -legacy)
openssl pkcs12 -in ../Certificates.p12 -clcerts -nokeys -out ../pass-cert.pem
openssl pkcs12 -in ../Certificates.p12 -nocerts -out ../pass-key.pem
openssl x509 -inform der -in ../AppleWWDRCAG4.cer -out ../wwdr.pem

openssl smime -binary -sign \
  -certfile ../wwdr.pem -signer ../pass-cert.pem -inkey ../pass-key.pem \
  -in manifest.json -out signature -outform DER
```

**6. Zip it into a `.pkpass`** (the files go at the top level of the zip, not
inside a folder):

```sh
zip -X ../ticket.pkpass pass.json manifest.json signature *.png
```

Any change to a file means regenerating `manifest.json` and `signature`, then
zipping again. Never commit the `.p12`, `.pem` key or its password to the repo.

**7. Host it and set the URL.** Put `ticket.pkpass` in the repo next to
`index.html` and set:

```js
walletUrl: "ticket.pkpass",
```

Safari only offers "Add to Apple Wallet" if the file is served as
`application/vnd.apple.pkpass`. Check with
`curl -sI https://<your-site>/ticket.pkpass | grep -i content-type`. A
self-signed `.pkpass` is Apple Wallet only. For Google Wallet use Option A, or
Google's own [Wallet API](https://developers.google.com/wallet).

### Image sizes

Apple sizes are in points. Supply 1×, 2× and 3× files (`icon.png`,
`icon@2x.png`, `icon@3x.png`). For Pass2U, upload the largest size.

| Image | 1× | 2× | 3× | Notes |
|---|---|---|---|---|
| `icon` | 29 × 29 | 58 × 58 | 87 × 87 | Required. Shown in notifications and on the lock screen. |
| `logo` | up to 160 × 50 | 320 × 100 | 480 × 150 | Top-left of the pass. Narrower usually looks better. |
| `strip` | 375 × 98 | 750 × 196 | 1125 × 294 | Optional banner behind the primary field. If you use a strip, don't also use a background or thumbnail. |

---

## Licence

[MIT](LICENSE). Use it, change it, send it to someone.
