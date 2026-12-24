import { call, session } from "./api.js";
import { TURNSTILE_SITE_KEY, WORDS } from "./config.js";
import { errorText } from "./lib.js";
import { $, message, show } from "./ui.js";

// Sign in (spec §3): the person's own number, the key from their link, and a Turnstile token.
// done() opens the plan in this page, so a song started by Yes keeps playing.
export function startLogin(link, done) {
  const form = $("loginForm");
  const err = $("loginError");
  const button = form.querySelector("button");
  let token = "";
  let widget = null;
  let tries = 0;
  $("loginEyebrow").textContent = WORDS.loginEyebrow(link.to);
  show("login");

  const render = () => {
    if (!window.turnstile) {
      // the script loads async; after ~10 s it isn't coming
      if (++tries > 50) return (err.textContent = "Couldn't load the human check. Check your connection, then reload.");
      return setTimeout(render, 200);
    }
    widget = window.turnstile.render("#turnstile", {
      sitekey: TURNSTILE_SITE_KEY,
      callback: (t) => {
        token = t;
        button.disabled = false;
      },
      "expired-callback": () => {
        token = "";
        button.disabled = true;
      },
      "error-callback": () => {
        token = "";
        button.disabled = true;
        err.textContent = errorText(400, { error: "turnstile" });
        return true; // handled, so Turnstile doesn't throw
      },
    });
  };
  render();

  form.onsubmit = async (e) => {
    e.preventDefault();
    if (!token) return;
    button.disabled = true;
    err.textContent = "";
    const body = { phone: form.elements.phone.value, key: link.key, turnstileToken: token };
    const r = await call("POST", `/api/plans/${link.planId}/login`, { body });
    if (r.status === 200) {
      session.set(link.planId, r.body.session);
      return done();
    }
    if (r.status === 404) return message("Plan not found", errorText(404));
    err.textContent = errorText(r.status, r.body);
    token = ""; // a token works once: get a new one
    window.turnstile.reset(widget);
  };
}
