import { WORDS as t } from "./config.js";
import { $, playSong, show } from "./ui.js";

// The guest's first visit (spec §3): "I can't" dodges three times while "Yes" grows, then gives in (v1).
// Yes starts the song and opens the sign-in.
export function startAsk(link, next) {
  const yes = $("yes");
  const no = $("no");
  $("eyebrow").textContent = t.askEyebrow(link.to, link.from); // names from the link: text only
  $("headline").innerHTML = t.headline; // written in config.js, never by a person
  $("intro").textContent = t.intro;
  yes.textContent = t.yes;
  no.textContent = t.excuses[0];

  const go = () => {
    playSong(); // first, inside the tap
    next();
  };
  let dodges = 0;
  const dodge = (e) => {
    if (dodges >= 3) return;
    if (e) e.preventDefault();
    dodges++;
    no.textContent = t.excuses[dodges];
    const x = (Math.random() * 80 - 40).toFixed(0); // stays on a 300px-wide screen
    const y = (Math.random() * 27).toFixed(0); // down only: up would land it on Yes
    no.style.transform = `translate(${x}px, ${y}px) scale(${1 - dodges * 0.16})`;
    no.style.fontSize = `${22 - dodges * 2}px`;
    no.style.opacity = `${1 - dodges * 0.18}`;
    yes.style.transform = `scale(${1 + dodges * 0.1})`; // 1.3× still fits a 300px screen
    yes.style.boxShadow = `0 ${10 + dodges * 6}px ${30 + dodges * 9}px -12px rgba(255,190,100,1)`;
    if (dodges >= 3) {
      no.style.transform = "translate(0,0) scale(.82)";
      no.style.opacity = "1";
    }
  };
  yes.onclick = go;
  no.onpointerenter = (e) => e.pointerType === "mouse" && dodge(e); // a tap is a click only, not a second dodge
  no.onclick = (e) => (dodges >= 3 ? go() : dodge(e));
  show("ask");
}
