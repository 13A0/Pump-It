import { createGameView } from "../ui/game-view.js";
import { createScreens } from "../ui/screens.js";
import { decimal } from "../ui/format.js";
import { Game } from "./engine.js";
import { load, createSaveWriter } from "./save.js";
import { upgrades } from "../data/content.js";
import { AssetManager, AudioManager } from "./assets.js";
import { Dialog } from "../ui/dialog.js";

const HUD_INTERVAL = 100;
const SAVE_INTERVAL = 3000;
const $ = (id) => document.getElementById(id);

// Some browsers deny access even to the localStorage getter.
function browserStorage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

const storage = browserStorage();
const writeSave = createSaveWriter(storage);
const restored = load(storage);
const game = new Game(restored.state);
const art = new AssetManager();
const audio = new AudioManager();
const dialog = new Dialog($("dialog"));

let lastFrame = performance.now();
let lastSavedAt = 0;
let pumpTimer;
let lastRendered = 0;
let pumpKey = null;

function notice(text) {
  $("notice").textContent = text;
}

function persist() {
  const ok = writeSave(game.state);
  $("save-status").textContent = ok
    ? "Progress saved on this device"
    : "Saving unavailable — keep this tab open";
}

art.mount($("scene"), "landscape");
art.mount($("pump-sprite"), "pump");
$("village").src = art.src("village");
$("water-effect").src = art.src("water");
for (const upgrade of upgrades) {
  const button = document.createElement("button");
  button.className = "upgrade";
  button.id = `upgrade-${upgrade.id}`;
  button.innerHTML = `<img src="${art.src(upgrade.icon)}" alt="">
    <span>
      <span class="level"></span>
      <strong>${upgrade.name}</strong>
      <span class="description">${upgrade.description}</span>
    </span>
    <span class="upgrade-price"></span>`;
  button.onclick = () => {
    if (dialog.element.open) return;
    if (game.buy(upgrade.id)) {
      audio.play("purchase");
      notice(
        `${upgrade.name} improved. Your contributed water stays with the community.`,
      );
      button.classList.remove("purchase-flash");
      void button.offsetWidth;
      button.classList.add("purchase-flash");
      sync();
      persist();
    }
  };
  $("upgrades").append(button);
}
const render = createGameView(game, dialog);
const screens = createScreens({
  game,
  dialog,
  audio,
  render,
  notice,
  persist,
  dismiss,
});

function dismiss() {
  dialog.close();
  lastFrame = performance.now();
  sync();
  persist();
}

function sync(force = true) {
  const pending = game.run?.pending;
  if (pending && !dialog.element.open) {
    screens.showDecision(pending);
    force = true;
  }
  const now = performance.now();
  if (
    force ||
    (!game.blocked &&
      !dialog.element.open &&
      now - lastRendered >= HUD_INTERVAL)
  ) {
    render();
    lastRendered = now;
  }
}

function pump() {
  if (dialog.element.open) return;
  const result = game.pump();
  if (!result) return;
  art.animate($("pump-sprite"), "pump");
  $("scene").classList.add("pumping");
  clearTimeout(pumpTimer);
  pumpTimer = setTimeout(() => $("scene").classList.remove("pumping"), 500);
  const floatingText = document.createElement("span");
  floatingText.className = `floating ${result.crit ? "crit" : ""}`;
  floatingText.textContent = `${result.crit ? "PERFECT! " : ""}+${decimal(result.amount)}`;
  $("floats").append(floatingText);
  setTimeout(() => floatingText.remove(), 1000);
  audio.play("pump");
  sync();
  if (game.run.pending) persist();
}

function togglePause() {
  if (dialog.element.open) return;
  if (!game.run || game.run.mode === "complete") {
    screens.showProjects();
    return;
  }
  game.run.mode = game.run.mode === "paused" ? "running" : "paused";
  lastFrame = performance.now();
  persist();
  render();
}

// Activate on release, never key repeat. The native button remains accessible with Enter/Space.
$("pump").onclick = pump;
$("pump").addEventListener("keydown", (e) => {
  if (["Space", "Enter"].includes(e.code) && e.repeat) e.preventDefault();
});
$("pause").onclick = togglePause;
$("restart").onclick = screens.showRestart;
$("skills").onclick = () =>
  screens.showSkills(
    game.run?.mode === "complete" ? "complete" : game.run ? "game" : "projects",
  );
$("help").onclick = screens.showHelp;
$("sound").onclick = () => {
  const enabled = audio.toggle();
  $("sound").textContent = enabled ? "Sound on" : "Sound off";
  $("sound").setAttribute("aria-pressed", String(enabled));
  audio.play("ui");
};
document.addEventListener("keydown", (e) => {
  if (dialog.element.open || e.altKey || e.ctrlKey || e.metaKey) return;
  if (
    e.target.isContentEditable ||
    ["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName)
  )
    return;
  if (e.code === "Space" && !["BUTTON", "A"].includes(e.target.tagName)) {
    e.preventDefault();
    if (!e.repeat) pumpKey = e.code;
  }
  if (e.code === "KeyP" && !e.repeat) togglePause();
});
document.addEventListener("keyup", (e) => {
  if (e.code === pumpKey) {
    pumpKey = null;
    if (!dialog.element.open) pump();
  }
});
document.addEventListener("visibilitychange", () => {
  pumpKey = null;
  if (document.hidden && game.run?.mode === "running") game.run.mode = "paused";
  lastFrame = performance.now();
  persist();
  render();
});
window.addEventListener("pagehide", persist);
window.addEventListener("blur", () => {
  pumpKey = null;
});

function loop(now) {
  const dt = (now - lastFrame) / 1000;
  lastFrame = now;
  if (!dialog.element.open && !document.hidden) game.tick(dt);
  sync(false);
  if (now - lastSavedAt > SAVE_INTERVAL) {
    persist();
    lastSavedAt = now;
  }
  requestAnimationFrame(loop);
}

notice(restored.message);
if (!game.run) screens.showProjects();
else {
  if (game.run.mode !== "complete") game.run.mode = "paused";
  sync();
}
requestAnimationFrame(loop);
