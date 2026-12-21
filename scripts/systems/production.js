import { streakLength, upgrades, rewards } from "../../data/content.js";

export function rates(game) {
  const run = game.run;
  if (!run) return { tap: 0, auto: 0 };
  const project = game.project;
  const permanent = game.permanent();
  const base = {
    tap: 10 + game.state.legacy * 2,
    auto: 0,
    power: 1,
    synergy: 0,
  };
  for (const upgrade of upgrades) {
    for (const [key, value] of Object.entries(upgrade.effect))
      base[key] = (base[key] || 0) + value * (run.levels[upgrade.id] || 0);
  }
  for (const id of run.bonuses) {
    for (const [key, value] of Object.entries(
      rewards.find((reward) => reward.id === id).effect,
    ))
      if (key !== "wallet") base[key] = (base[key] || 0) + value;
  }
  const manualCondition =
    project.manual < 1 && permanent.access
      ? 1 - (1 - project.manual) / 2
      : project.manual;
  let tap =
    base.tap * base.power * (1 + (permanent.manual || 0)) * manualCondition;
  let auto =
    base.auto *
    base.power *
    (1 + (permanent.automation || 0)) *
    (1 + base.synergy * (run.levels.solar || 0)) *
    project.auto;
  if (run.streak >= streakLength) auto *= 1 + (permanent.hybrid || 0);
  for (const effect of run.effects) {
    tap *= (effect.production ?? 1) * (effect.manual ?? 1);
    auto *= (effect.production ?? 1) * (effect.auto ?? 1);
  }
  return { tap, auto };
}

export function cost(game, id) {
  const upgrade = upgrades.find((upgrade) => upgrade.id === id);
  if (!upgrade || !game.run) return Infinity;
  return Math.ceil(
    upgrade.cost *
      upgrade.growth ** (game.run.levels[id] || 0) *
      game.project.cost *
      (1 - (game.permanent().discount || 0)) *
      game.run.effects.reduce(
        (multiplier, effect) => multiplier * (effect.cost || 1),
        1,
      ),
  );
}
