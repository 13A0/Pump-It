import { upgrades, milestonePercentages } from "../data/content.js";
import { fmt, decimal, time } from "./format.js";
const setText = (element, value) => {
  const text = String(value);
  if (element.textContent !== text) element.textContent = text;
};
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
    setText($("percent"), `${Math.floor(percent)}%`);
    const objectives = [];
    if (project.minPumps)
      objectives.push(
        `${Math.min(run.pumps, project.minPumps)} / ${project.minPumps} manual pumps`,
      );
    if (project.minUpgrades)
      objectives.push(
        `${Math.min(
          game.equipmentLevels,
          project.minUpgrades,
        )} / ${project.minUpgrades} equipment levels`,
      );
    setText(
      $("objective"),
      objectives.length
        ? `Field objectives: ${objectives.join(" · ")}`
        : "Every drop brings the village to life.",
    );
    setText($("conditions"), project.condition);
    setText($("manual-rate"), `${decimal(rates.tap)} L / pump`);
    setText($("auto-rate"), `${decimal(rates.auto)} L / sec`);
    setText(
      pumpLabel,
      `+${decimal(rates.tap * game.comboMultiplier)} L / pump`,
    );
    setText(
      $("status"),
      run.mode === "complete"
        ? "CLEAN WATER IS FLOWING"
        : dialog.element.open || run.mode === "paused"
          ? "EXPEDITION PAUSED"
          : "WATER IN MOTION",
    );
    setText(
      $("streak"),
      run.streak >= 5
        ? `IN THE FLOW · ×${decimal(game.comboMultiplier)}`
        : `FIND YOUR FLOW · ${run.streak} / 5`,
    );
    $("streak").classList.toggle("active", run.streak >= 5);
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
        .map(
          (percent) =>
            `<span class="mile ${run.milestones.includes(percent) ? "done" : ""}">${run.milestones.includes(percent) ? "✓ " : ""}${percent}%</span>`,
        )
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
      $("effects").replaceChildren(
        ...run.effects.map((effect) => {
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
        }),
      );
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
