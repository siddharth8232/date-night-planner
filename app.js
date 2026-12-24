// Entry point: picks the screen from the link and the saved session (spec §3, §7).
import { errorText, parseHash } from "./js/lib.js";
import { session } from "./js/api.js";
import { message } from "./js/ui.js";
import { startNewPlan } from "./js/newplan.js";
import { startAsk } from "./js/ask.js";
import { startLogin } from "./js/login.js";
import { startPlan } from "./js/plan.js";

const link = parseHash(location.hash);
window.addEventListener("hashchange", () => location.reload());

if (link.bad) message("Plan not found", errorText(404));
else if (!link.planId) startNewPlan();
else if (session.get(link.planId)) startPlan(link.planId);
// A link without a key (the plain "Tell her" link) can't sign anyone in, so it never calls login.
else if (!link.key) message("Open your own link", "This link is for someone who is already signed in. Open the link that was sent to you.");
else if (link.host) startLogin(link, () => startPlan(link.planId));
else startAsk(link, () => startLogin(link, () => startPlan(link.planId)));
