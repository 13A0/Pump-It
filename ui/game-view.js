import {
  streakLength,
  upgrades,
  milestonePercentages,
} from "../data/content.js";
import { fmt, decimal, time } from "./format.js";
import { remainingObjectives } from "../scripts/systems/projects.js";

const setText = (element, value) => {
  const text = String(value);
  if (element.textContent !== text) element.textContent = text;
};

function objectiveText(run, project) {
  if (run.mode === "complete") return "Expedition complete!";
  const { pumps, upgrades } = remainingObjectives(run, project);
  const actions = [];
  if (pumps)
    actions.push(`pump ${pumps} more ${pumps === 1 ? "time" : "times"}`);
  if (upgrades)
    actions.push(
      `buy ${upgrades} equipment ${upgrades === 1 ? "level" : "levels"} in the workshop`,
    );
  if (!actions.length) {
    return run.produced >= project.goal
      ? "Claim your remaining rewards to finish."
      : "Reach the water target to finish.";
  }
  const lead =
    run.produced >= project.goal ? "Water goal met! To finish," : "Also";
  return `${lead} ${actions.join(" and ")}.`;
}

function expeditionStatus(run, paused) {
  if (run.mode === "complete") return "CLEAN WATER IS FLOWING";
  if (paused) return "EXPEDITION PAUSED";
  return "WATER IN MOTION";
}

function effectLabel(effect) {
  const span = document.createElement("span");
  span.className = "effect";
  const mods = [
    ["production", "production"],
    ["manual", "manual"],
    ["auto", "automation"],
    ["cost", "equipment cost"],
  ]
    .filter(([key]) => effect[key] !== undefined)
    .map(([key, label]) => {
      const change = Math.round((effect[key] - 1) * 100);
      return `${change > 0 ? "+" : ""}${change}% ${label}`;
    })
    .join(", ");
  span.textContent = `${effect.name}: ${mods} · ${Math.ceil(effect.left)}s`;
  return span;
}

export function createGameView(game, dialog) {
  const elements = new Map();
  const $ = (id) => {
    if (!elements.has(id)) elements.set(id, document.getElementById(id));
    return elements.get(id);
  };
  const previous = {};
  const progress = document.querySelector(".progress");
  const pumpLabel = $("pump").querySelector("span");
  const shop = new Map(
    upgrades.map((upgrade) => {
      const button = $(`upgrade-${upgrade.id}`);
      return [
        upgrade.id,
        {
          button,
          level: button.querySelector(".level"),
          price: button.querySelector(".upgrade-price"),
        },
      ];
    }),
  );
  return function render() {
    const run = game.run;
    const project = game.project;
    const rates = game.rates();
    const paused = game.blocked || dialog.element.open;
    setText($("kp"), fmt(game.state.points));
    $("pump").disabled = paused;
    if (!run) {
      for (const { button } of shop.values()) button.disabled = true;
      $("restart").disabled = true;
      setText($("pause"), "Choose expedition →");
      return;
    }
    $("restart").disabled = dialog.element.open || run.mode === "complete";
    setText($("location"), project.location.toUpperCase());
    setText($("project-title"), project.name);
    setText(
      $("difficulty"),
      `${project.difficulty} · Expedition ${(project.stage ?? 0) + 1}`,
    );
    setText($("produced"), fmt(run.produced));
    setText($("goal"), fmt(project.goal));
    setText($("wallet"), fmt(run.wallet));
    setText($("time"), time(run.elapsed));
    const percent = Math.min(100, (run.produced / project.goal) * 100);
    $("progress-fill").style.width = `${percent}%`;
    progress.setAttribute("aria-valuenow", Math.floor(percent));
    setText($("percent"), `${Math.floor(percent)}% water`);
    setText($("objective"), objectiveText(run, project));
    $("objective").classList.toggle(
      "needs-action",
      run.produced >= project.goal && run.mode !== "complete",
    );
    setText($("conditions"), project.condition);
    setText($("manual-rate"), `${decimal(rates.tap)} L / pump`);
    setText($("auto-rate"), `${decimal(rates.auto)} L / sec`);
    setText(
      pumpLabel,
      `+${decimal(rates.tap * game.comboMultiplier)} L / pump`,
    );
    setText($("status"), expeditionStatus(run, paused));
    setText(
      $("streak"),
      run.streak >= streakLength
        ? `IN THE FLOW · ×${decimal(game.comboMultiplier)}`
        : `FIND YOUR FLOW · ${run.streak} / ${streakLength}`,
    );
    $("streak").classList.toggle("active", run.streak >= streakLength);
    setText(
      $("pause"),
      run.mode === "complete"
        ? "Next expedition →"
        : run.mode === "paused"
          ? "Resume →"
          : "Pause",
    );
    $("scene").classList.toggle("automated", !paused && rates.auto > 0);
    $("village").style.opacity = 0.4 + (0.6 * percent) / 100;
    for (const upgrade of upgrades) {
      const { button, level, price } = shop.get(upgrade.id);
      const cost = game.cost(upgrade.id);
      setText(level, `LV ${run.levels[upgrade.id] || 0}`);
      setText(price, `${fmt(cost)} L ↗`);
      button.disabled = paused || run.wallet < cost;
      button.classList.toggle("affordable", !button.disabled);
    }
    const milestonesKey = JSON.stringify(run.milestones);
    if (previous.milestones !== milestonesKey) {
      previous.milestones = milestonesKey;
      $("milestones").innerHTML = milestonePercentages
        .map((percent) => {
          const done = run.milestones.includes(percent);
          return `<span class="mile ${done ? "done" : ""}">${done ? "✓ " : ""}${percent}%</span>`;
        })
        .join("");
    }
    const effectsKey = JSON.stringify(
      run.effects.map(({ left, ...effect }) => ({
        ...effect,
        left: Math.ceil(left),
      })),
    );
    if (previous.effects !== effectsKey) {
      previous.effects = effectsKey;
      $("effects").replaceChildren(...run.effects.map(effectLabel));
    }
    const journalKey = JSON.stringify(run.log.slice(0, 3));
    if (previous.journal !== journalKey) {
      previous.journal = journalKey;
      $("journal").replaceChildren(
        ...(run.log.length
          ? run.log
          : ["A new expedition. Make your first drop count."]
        )
          .slice(0, 3)
          .map((text) => {
            const paragraph = document.createElement("p");
            paragraph.textContent = text;
            return paragraph;
          }),
      );
    }
  };
}
