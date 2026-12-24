# Builds the phone mockup pages (scene from the earlier invite + planner overlays).
import pathlib
here = pathlib.Path(__file__).parent
SCENE = """
<div id="scene">
  <div class="room"></div>
  <div class="window"><div class="street"><div class="stars"></div><div class="buildings"></div><div class="vespa"></div></div><div class="window-frame"></div></div>
  <div class="string-lights"></div>
  <div class="table">
    <div class="dish"><span class="steam s1"></span><span class="steam s2"></span><span class="steam s3"></span></div>
    <div class="bottle red"></div><div class="bottle white"></div>
    <div class="glass left"></div><div class="glass right"></div>
    <div class="flask-vase"><span class="flower"></span></div>
    <div class="candle"><span class="flame"></span><span class="glow"></span></div>
  </div>
  <div class="motes"></div>
</div>"""
NP = """
<div id="now-playing"><div class="vinyl"><span class="vinyl-hole"></span></div>
  <div class="np-text"><span class="np-title">Scenes from an Italian Restaurant</span><span class="np-artist">Billy Joel · 1977</span></div>
  <div class="equalizer"><span class="bar"></span><span class="bar"></span><span class="bar"></span><span class="bar"></span><span class="bar"></span></div></div>
<button id="audio-toggle">🔊</button>"""
HEAD = '<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="scene.css?v=4"><link rel="stylesheet" href="ui.css?v=4"></head>'

STOPS = """
<div class="eyebrow">Saturday, January 9 · West Village</div>
<div class="title">Pizza and a bookshop</div>
<div class="sub">⏳ 1 change waiting for you</div>
<div class="tl">
  <div class="st"><div class="t">7:00 PM</div><div class="n">Trattoria</div><div class="m">1 Bleecker St · 📍 Maps · 🔗 opentable.com</div><div class="note">Order the pizza: the Maillard reaction does the work.</div></div>
  <div class="st wait"><div class="t">9:00 PM</div><div class="n">Bookshop</div><div class="m">Find each other a book under $15</div><span class="pill">NEW · Ana added this</span><div class="btns"><span class="b y">✓ Approve</span><span class="b">✎ Change</span><span class="b">✗</span></div></div>
</div>"""

pages = {
 "ask.html": f"""{HEAD}<body class="playing">{SCENE}{NP}
<div class="ask">
  <div class="eyebrow">for Ana, from Sam</div>
  <h2>We have chemistry.<br><em>Let's run the experiment.</em></h2>
  <p>An evening has been planned. You're the missing reagent.</p>
  <div class="answers"><span class="yes">Yes, let's react 🍷</span><span class="no">I can't</span></div>
</div></body></html>""",
 "plan.html": f"""{HEAD}<body class="dim playing">{SCENE}<div class="lightsTop"></div>{NP}
<div class="page">{STOPS}</div>
<div class="sheet"><div class="grab"></div>
  <div class="who ai">✨ Catalyst</div>
  <div class="msg ai">Want a sweet finish? Amorino is open till midnight, 4 min from the bookshop.</div>
  <div class="inp"><span>Message Ana or ask Catalyst…</span><span class="spark">✨</span><span class="send">↑</span></div>
</div></body></html>""",
 "chat.html": f"""{HEAD}<body class="dim playing">{SCENE}<div class="lightsTop"></div>{NP}
<div class="page"><div class="eyebrow">Saturday, January 9</div><div class="title">Pizza and a bookshop</div></div>
<div class="sheet open"><div class="grab"></div>
  <div class="hint">✨ Catalyst reads this chat · suggestions need both your yeses</div>
  <div class="who">Ana</div><div class="msg her">Something sweet after the bookshop? 🍨</div>
  <div class="who ai">✨ Catalyst</div><div class="msg ai">A reaction this good needs a sweet finish. Amorino on Bleecker is open till midnight, 4 min walk from the bookshop.</div>
  <div class="card-in"><div class="t" style="font-size:10.5px;letter-spacing:.08em;color:#ffd27a;font-weight:700">10:30 PM · CATALYST SUGGESTS</div><div style="font-family:'Playfair Display',serif;font-size:16px">Amorino Gelato</div><div style="color:rgba(247,234,215,.65);font-size:11px">60 Bleecker St · 📍 Maps</div><div class="btns"><span class="b y">✓ Approve</span><span class="b">✎ Change</span><span class="b">✗</span></div></div>
  <div class="who r">You</div><div class="msg me">Yes!! the rose-shaped cone 🌹</div>
  <div class="chips"><span class="chip">✨ Suggest a plan</span><span class="chip">✨ Tidy my plan</span></div>
  <div class="inp"><span>Message Ana or ask Catalyst…</span><span class="spark">✨</span><span class="send">↑</span></div>
</div></body></html>""",
 "night.html": f"""{HEAD}<body class="dim playing">{SCENE}<div class="lightsTop"></div>{NP}
<div class="page">
  <div class="eyebrow">Tonight · stop 2 of 3</div>
  <div class="title">Pizza and a bookshop</div>
  <div class="tl">
    <div class="st"><div class="t">7:00 PM · DONE</div><div class="n">Trattoria</div><div class="m">Yield 80% ✓</div></div>
    <div class="st now"><div class="t">9:00 PM · NOW</div><div class="n">Bookshop</div><div class="note">Find each other a book under $15.</div><div class="m" style="margin-top:6px">📍 Walk here · 4 min</div><div class="yield"><span>20%</span><span>40%</span><span>60%</span><span class="on">80%</span><span>100%</span></div></div>
    <div class="st off"><div class="t">10:30 PM</div><div class="n">Amorino Gelato</div><div class="m">Unlocks next</div></div>
  </div>
</div>
<div class="sheet"><div class="grab"></div><div class="inp"><span>Message Ana…</span><span class="spark">✨</span><span class="send">↑</span></div></div>
</body></html>""",
}

FIELD = lambda label, value="", ph="": f'<div class="fld"><span>{label}</span><div class="in{" ph" if not value else ""}">{value or ph}</div></div>'
pages["newplan.html"] = f"""{HEAD}<body class="dim playing">{SCENE}<div class="lightsTop"></div>{NP}
<div class="page scroll">
  <div class="eyebrow">New plan</div>
  <div class="title">Plan a night together</div>
  <div class="sub">You each get your own link. Every change waits for the other's yes.</div>
  <div class="card">
    {FIELD("Title", "Pizza and a bookshop")}
    <div class="row">{FIELD("Date", "Sat, Jan 9")}{FIELD("Area · optional", "West Village")}</div>
    <div class="fld"><span>Words</span><div class="seg"><span>Romantic</span><span class="on">⚗️ Chemistry</span></div></div>
    {FIELD("About us · optional", "She's a chemistry researcher, loves old bookshops and gelato")}
    <div class="row">{FIELD("Your name", "Sam")}{FIELD("Their name", "Ana")}</div>
    <div class="row">{FIELD("Your phone", "+1 555 123 4567")}{FIELD("Their phone", "+1 555 765 4321")}</div>
    {FIELD("Owner key", "••••••••••••")}
    <div class="cta">Create the plan</div>
  </div>
</div></body></html>"""
pages["created.html"] = f"""{HEAD}<body class="dim playing">{SCENE}<div class="lightsTop"></div>{NP}
<div class="page">
  <div class="eyebrow">Plan created 🥂</div>
  <div class="title">Pizza and a bookshop</div>
  <div class="sub">Each of you signs in with your own link and your own phone number. These links show only now.</div>
  <div class="card"><div class="lbl">Ana's link</div><div class="linkbox">…/date-night-planner/#p=Xq3…&amp;k=…</div><div class="cta sm">Send it to Ana ↗</div></div>
  <div class="card"><div class="lbl">Your link · keep it</div><div class="linkbox">…/date-night-planner/#p=Xq3…&amp;k=…&amp;h=1</div><div class="ghost sm">Copy</div></div>
  <div class="cta">Open the plan →</div>
</div></body></html>"""
pages["signin.html"] = f"""{HEAD}<body class="playing">{SCENE}{NP}
<div class="ask signin">
  <div class="eyebrow">One last step, Ana</div>
  <h2>Who's this?</h2>
  <p>The number this plan was made with. You stay signed in on this phone.</p>
  <div class="card left">{FIELD("Your phone, with country code", "", "+1 555 765 4321")}
    <div class="turn">✓ Success! <span>Cloudflare</span></div>
    <div class="cta">Sign in</div></div>
</div></body></html>"""
pages["stop.html"] = f"""{HEAD}<body class="dim playing">{SCENE}<div class="lightsTop"></div>{NP}
<div class="page">{STOPS}</div>
<div class="sheet form"><div class="grab"></div>
  <h4>Change this stop</h4>
  <div class="row">{FIELD("Time", "9:30 PM")}{FIELD("Place", "Bookshop")}</div>
  {FIELD("Address · optional", "", "Street, city")}
  {FIELD("Notes · one per line", "Find each other a book under $15")}
  {FIELD("Google Maps link · optional", "", "Paste from Google Maps → Share")}
  {FIELD("Booking link · optional", "", "https://…")}
  <div class="chk">☑ Rate this stop on the night</div>
  <div class="row"><div class="cta">Propose</div><div class="ghost">Cancel</div></div>
</div></body></html>"""
for name, html in pages.items():
    (here / name).write_text(html)
print(sorted(pages))
