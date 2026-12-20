import { createGameView } from "../ui/game-view.js";
import { fmt, decimal, time } from "../ui/format.js";
import { Game } from "./engine.js";
import { load, createSaveWriter } from "./save.js";
import { upgrades, rewards, skills, events } from "../data/content.js";
import { AssetManager, AudioManager } from "./assets.js";
import { Dialog } from "../ui/dialog.js";
const $ = (id) => document.getElementById(id);
let storage;
try {
  storage = window.localStorage;
} catch {
  storage = {
    getItem() {
      throw Error();
    },
    setItem() {
      throw Error();
    },
  };
}
const restored = load(storage);
const game = new Game(restored.state);
const art = new AssetManager();
const audio = new AudioManager();
const dialog = new Dialog($("dialog"));

let shownDecision = null;
let menu = null;
let lastFrame = performance.now();
let lastSavedAt = 0;
let pumpTimer;
let lastRendered = 0;
let pumpKey = null;

const HUD_INTERVAL = 100;
const SAVE_INTERVAL = 3000;
function notice(text) {
  $("notice").textContent = text;
}
const writeSave = createSaveWriter(storage);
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

function dismiss() {
  dialog.close();
  menu = null;
  shownDecision = null;
  lastFrame = performance.now();
  sync();
  persist();
}
function sync(force = true) {
  const pending = game.run?.pending;
  if (!menu && pending && shownDecision !== pending) {
    shownDecision = pending;
    force = true;
    if (pending.type === "milestone") showMilestone(pending);
    else if (pending.type === "event") showEvent(pending);
    else showResults();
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
function showMilestone(pending) {
  audio.play("milestone");
  dialog.choices({
    eyebrow: `${pending.percent}% MILESTONE / FIELD UPGRADE`,
    title: "A little extra momentum.",
    description:
      "The community is growing. Choose one free upgrade for this expedition.",
    items: pending.choices.map((id) => ({
      ...rewards.find((x) => x.id === id),
    })),
    onConfirm: (id) => {
      if (game.chooseReward(id)) {
        notice("Milestone upgrade installed. Keep the water flowing!");
        dismiss();
      }
    },
  });
}
function showEvent(pending) {
  const event = events.find((event) => event.id === pending.id);
  dialog.choices({
    eyebrow: event.category.toUpperCase(),
    title: event.name,
    description: event.description,
    items: event.choices.map((choice, index) => {
      const price = game.eventCost(choice);
      const locked = choice.skill && !game.state.skills.includes(choice.skill);
      const costLabel = choice.cost ? `Cost: ${fmt(price)} L � ` : "";
      const availability = locked
        ? "Requires Repair protocol"
        : `Available: ${fmt(game.run.wallet)} L`;
      return {
        id: index,
        name: choice.name,
        description: choice.description,
        meta: costLabel + availability,
        disabled: game.run.wallet < price || locked,
      };
    }),
    onConfirm: (id) => {
      if (game.chooseEvent(id)) {
        notice(game.run.log[0]);
        dismiss();
      }
    },
  });
}
function showResults() {
  const run = game.run;
  audio.play("complete");
  $("scene").classList.add("celebrate");
  dialog.show(
    `<div class="results-symbol" aria-hidden="true">✦</div>
      <p class="eyebrow">PROJECT COMPLETE / CLEAN WATER IS FLOWING</p>
      <h2>A community. A new beginning.</h2>
      <p>${game.project.location} has a reliable water supply. Your knowledge carries forward.</p>
      <div class="result-grid">
        <div><strong>+${run.reward} KP</strong><small>Permanent knowledge earned</small></div>
        <div><strong>${time(run.elapsed)}</strong><small>Active expedition time</small></div>
        <div><strong>${fmt(run.produced)} L</strong><small>Total water contributed</small></div>
        <div><strong>${game.equipmentLevels}</strong><small>Equipment levels acquired</small></div>
        <div><strong>${run.eventCount}</strong><small>Events encountered</small></div>
        <div><strong>${run.bonuses.length}</strong><small>Milestone decisions</small></div>
      </div>
      <p>By hand: ${fmt(run.manualWater)} L · By machine: ${fmt(run.autoWater)} L</p>
      <div class="dialog-actions"></div>`,
  );
  const actions = dialog.body.querySelector(".dialog-actions");
  actions.append(
    dialog.button("Explore permanent skills", () => showSkills("complete")),
    dialog.button("Choose next expedition →", showProjects),
  );
  persist();
}
function showProjects() {
  menu = "projects";
  const offers = game.offers();
  persist();
  dialog.choices({
    eyebrow: `EXPEDITION ${game.state.completed + 1} / CHOOSE ONE OF THREE`,
    title: "Where will you make a difference?",
    description:
      "Each success raises the water target. Objectives and conditions vary independently. Knowledge stays; temporary progress resets.",
    items: offers.map((project) => ({
      id: project.id,
      name: project.name,
      description: `${project.location}. ${project.description}`,
      meta: `${project.difficulty.toUpperCase()} · ${fmt(project.goal)} L · ${project.kp + (game.permanent().kp || 0)} KP<br>${project.condition}<br>Objective: ${project.objective}`,
    })),
    onConfirm: (id) => {
      if (game.start(id)) {
        $("scene").classList.remove("celebrate");
        notice(
          "Expedition underway. Pump or press Space to get water flowing.",
        );
        dismiss();
      }
    },
    extra: (actions) =>
      actions.append(
        dialog.button(
          "Permanent skill tree",
          () => showSkills("projects"),
          false,
          "secondary",
        ),
      ),
  });
  render();
}
function showSkills(back = "game") {
  menu = "skills";
  dialog.show(
    `<p class="eyebrow">PERMANENT PROGRESSION / ${game.state.points} KNOWLEDGE POINTS</p>
      <h2>Good ideas travel further.</h2>
      <p>Follow a branch, or combine disciplines. Skills apply immediately and stay with you across expeditions.</p>
      <p class="input-hint">Release controls before choosing a skill.</p>
      <div class="skill-tree"></div>
      <div class="dialog-actions"></div>`,
  );
  const tree = dialog.body.querySelector(".skill-tree");
  for (const branch of [...new Set(skills.map((skill) => skill.branch))]) {
    const column = document.createElement("section");
    column.className = "skill-branch";
    const heading = document.createElement("h3");
    heading.textContent = branch;
    column.append(heading);
    for (const skill of skills.filter((skill) => skill.branch === branch)) {
      const owned = game.state.skills.includes(skill.id);
      const missingRequirement = skill.requires.find(
        (id) => !game.state.skills.includes(id),
      );
      const locked = Boolean(missingRequirement);
      const button = dialog.button(
        "",
        () => showSkillUnlock(skill, back),
        owned || locked || game.state.points < skill.cost,
        `skill-node ${owned ? "owned" : ""}`,
      );
      button.innerHTML = `<strong>${skill.name}</strong><span>${skill.description}</span><small>${owned ? "✓ Unlocked" : locked ? `Requires ${skills.find((required) => required.id === missingRequirement).name}` : `${skill.cost} KP · ${game.state.points >= skill.cost ? "Available" : "Save more knowledge"}`}</small>`;
      column.append(button);
    }
    tree.append(column);
  }
  dialog.body.querySelector(".dialog-actions").append(
    dialog.button(
      back === "game" ? "Return to expedition" : "Back to expedition planning",
      () => {
        menu = null;
        if (back === "complete") {
          shownDecision = game.run.pending;
          showResults();
        } else if (back === "projects") showProjects();
        else dismiss();
      },
    ),
  );
  render();
}
function showSkillUnlock(skill, back) {
  dialog.choices({
    eyebrow: `${skill.branch.toUpperCase()} / PERMANENT SKILL`,
    title: skill.name,
    description: skill.description,
    items: [
      {
        id: skill.id,
        name: `Unlock for ${skill.cost} KP`,
        description: `You have ${game.state.points} KP. This bonus persists through every future expedition.`,
      },
    ],
    onConfirm: (id) => {
      if (game.unlock(id)) {
        audio.play("purchase");
        persist();
        showSkills(back);
      }
    },
    extra: (actions) =>
      actions.append(
        dialog.button(
          "Back to tree",
          () => showSkills(back),
          false,
          "secondary",
        ),
      ),
  });
}

function showHelp() {
  menu = "help";
  dialog.show(
    `<p class="eyebrow">YOUR FIELD GUIDE</p>
      <h2>Make every drop count.</h2>
      <ol class="guide">
        <li>Pump water by clicking the yellow button or pressing <b>Space</b>. Five pumps within 1.2 seconds build a ×1.5 streak.</li>
        <li><b>Available water</b> buys equipment. <b>Contributed water</b> only increases. Equipment is temporary; experiment with combinations.</li>
        <li>At 25%, 50% and 75%, select a free upgrade, then confirm it. All decisions pause production and timers.</li>
        <li>Events change production or equipment costs. Read the trade-offs. Negative effects expire during active play; there is no game-over.</li>
        <li>Fill the target and finish the field objective to earn permanent KP. Spend it in four connected skill branches, then choose a new expedition.</li>
        <li>Projects can be replayed. Easy options stay gentler than the other offers, but all tiers grow with each completed expedition. Saves include your current run and pending choices.</li>
      </ol>
      <p>Press P to pause. Hidden tabs pause automatically; there is no offline production. Manual rate excludes combo and critical bonuses.</p>
      <div class="dialog-actions"></div>`,
  );
  dialog.body
    .querySelector(".dialog-actions")
    .append(dialog.button("Back to the field", dismiss));
  render();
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
    showProjects();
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
$("restart").onclick = () => {
  if (!game.run || game.run.mode === "complete" || dialog.element.open) return;
  menu = "restart";
  dialog.choices({
    eyebrow: "START AGAIN / KEEP YOUR KNOWLEDGE",
    title: "A fresh start?",
    description:
      "This project will restart with no water, equipment or temporary effects. Permanent skills and knowledge stay with you.",
    items: [
      {
        id: "restart",
        name: "Restart this expedition",
        description: "Return to the same community with a fresh setup.",
      },
    ],
    onConfirm: () => {
      if (game.restart()) dismiss();
    },
    extra: (actions) =>
      actions.append(
        dialog.button("Keep playing", dismiss, false, "secondary"),
      ),
  });
  render();
};
$("skills").onclick = () =>
  showSkills(
    game.run?.mode === "complete" ? "complete" : game.run ? "game" : "projects",
  );
$("help").onclick = showHelp;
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
if (!game.run) showProjects();
else {
  game.run.mode = game.run.mode === "complete" ? "complete" : "paused";
  sync();
}
render();
requestAnimationFrame(loop);
