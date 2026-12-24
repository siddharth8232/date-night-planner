import { call, session } from "./api.js";
import { WORDS } from "./config.js";
import { errorText, planLinks } from "./lib.js";
import { $, clearErrors, copy, fieldError, share, show, toast } from "./ui.js";

// The New plan form (spec §3). The owner key is typed each time (a password manager can fill it): it is
// never stored, because siddharth8232.github.io is shared with other Pages sites (D22).
export function startNewPlan() {
  const form = $("newPlanForm");
  show("newPlan");

  form.onsubmit = async (e) => {
    e.preventDefault();
    clearErrors(form);
    const f = form.elements;
    const owner = f.owner.value.trim();
    if (!owner) return fieldError(form, "owner");
    const body = {
      details: { title: f.title.value, date: f.date.value, area: f.area.value, about: f.about.value, walletUrl: "" },
      host: { name: f.hostName.value, phone: f.hostPhone.value },
      guest: { name: f.guestName.value, phone: f.guestPhone.value },
    };
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    const r = await call("POST", "/api/plans", { body, owner });
    button.disabled = false;
    if (r.status === 401) return fieldError(form, "owner", errorText(401, r.body));
    if (r.status === 400 && r.body.field) return fieldError(form, r.body.field);
    if (r.status !== 200) return toast(errorText(r.status, r.body));

    session.set(r.body.planId, r.body.session);
    const names = { host: body.host.name.trim(), guest: body.guest.name.trim() };
    showLinks(planLinks(location.origin + location.pathname, r.body.planId, r.body.keys, names), names.guest, body.details.title.trim());
  };
}

// Both links, shown once (spec §7 screen 1). The host is already signed in on this device.
function showLinks(links, guestName, title) {
  $("linksTitle").textContent = title;
  $("guestLinkLabel").textContent = `${guestName}'s link · send it now`;
  $("shareGuest").textContent = `Send it to ${guestName} ↗`;
  $("guestLink").textContent = links.guest;
  $("hostLink").textContent = links.host;
  $("shareGuest").onclick = () => share(WORDS.invite(links.guest));
  $("copyHost").onclick = () => copy(links.host); // the host's own link: never the share sheet
  $("openPlan").onclick = () => (location.href = links.host);
  show("links");
}
