import { detailsAction, errorText, stopAction } from "./lib.js";
import { $, clearErrors, fieldError, toast } from "./ui.js";

const BLANK = { time: "19:00", name: "", address: "", notes: [], mapsUrl: "", bookingUrl: "", rate: false };
const DETAIL_KEYS = ["title", "date", "area", "about", "walletUrl"];

// The stop form (spec §7). The action is worked out from the plan as it was when the form opened,
// so a change that arrived while the form was open gets 409 ("That just changed") instead of being
// countered unseen.
// api = { state: () => ({ plan, me }), act: (action) => Promise<{ status, body }> }
export function openStopForm(api, stopId, title) {
  const dialog = $("stopDialog");
  const form = $("stopForm");
  const f = form.elements;
  const { plan: opened, me } = api.state();
  const s = stopId && opened.stops.find((x) => x.id === stopId);
  const start = s ? (s.pending && s.pending.kind !== "remove" ? s.pending.data : s.agreed) : BLANK;
  f.time.value = start.time;
  f.name.value = start.name;
  f.address.value = start.address;
  f.notes.value = start.notes.join("\n");
  f.mapsUrl.value = start.mapsUrl;
  f.bookingUrl.value = start.bookingUrl;
  f.rate.checked = start.rate;
  $("stopFormTitle").textContent = title;
  form.onsubmit = async (e) => {
    e.preventDefault();
    const data = {
      time: f.time.value,
      name: f.name.value,
      address: f.address.value,
      notes: f.notes.value.split("\n").map((n) => n.trim()).filter(Boolean),
      mapsUrl: f.mapsUrl.value.trim(),
      bookingUrl: f.bookingUrl.value.trim(),
      rate: f.rate.checked,
    };
    const action = stopAction(opened, me, stopId, data);
    if (!action) {
      dialog.close();
      return toast("That stop was removed");
    }
    await save(dialog, form, api, action);
  };
  open(dialog, form);
}

// The details form: a details edit always sends the whole Details object (spec §6).
export function openDetailsForm(api) {
  const dialog = $("detailsDialog");
  const form = $("detailsForm");
  const f = form.elements;
  const { plan: opened, me } = api.state();
  const start = opened.detailsPending ? opened.detailsPending.data : opened.details;
  for (const k of DETAIL_KEYS) f[k].value = start[k] || "";
  form.onsubmit = async (e) => {
    e.preventDefault();
    const data = Object.fromEntries(DETAIL_KEYS.map((k) => [k, f[k].value.trim()]));
    await save(dialog, form, api, detailsAction(opened, me, data));
  };
  open(dialog, form);
}

function open(dialog, form) {
  clearErrors(form);
  dialog.querySelector("[data-close]").onclick = () => dialog.close();
  dialog.onclose = () => document.body.append($("toast")); // a toast shown as it closes (409) stays seen
  dialog.showModal();
}

// Closes on success, and on 409/404/401 (act() has said why). On any other error the form
// stays open with what was typed (spec §7).
async function save(dialog, form, api, action) {
  clearErrors(form);
  const button = form.querySelector('button[type="submit"]');
  const mine = form.onsubmit;
  button.disabled = true;
  const r = await api.act(action);
  button.disabled = false;
  if (form.onsubmit !== mine) return; // cancelled, and the form now belongs to another edit
  if (r.status === 200 || r.status === 401 || r.status === 404 || r.status === 409) dialog.close();
  else if (r.status === 400 && r.body.field) fieldError(form, r.body.field);
  else if (r.status === 400) toast(errorText(400, r.body));
}
