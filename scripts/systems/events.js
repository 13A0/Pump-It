import { events } from "../../data/content.js";

export function triggerEvent(game, id) {
  if (game.blocked) return false;
  const event = events.find((event) => event.id === id);
  if (!event) return false;
  game.run.pending = { type: "event", id };
  game.run.eventCount++;
  return true;
}

export function eventCost(game, choice) {
  return Math.ceil((choice.cost || 0) * game.project.goal);
}

export function chooseEvent(game, index) {
  const run = game.run;
  if (!Number.isInteger(index) || index < 0 || run?.pending?.type !== "event")
    return false;
  const event = events.find((event) => event.id === run.pending.id);
  const choice = event.choices[index];
  if (!choice) return false;
  const price = game.eventCost(choice);
  if (
    run.wallet < price ||
    (choice.skill && !game.state.skills.includes(choice.skill))
  )
    return false;
  run.wallet -= price;
  let effect = choice.effect;
  let outcome = choice.name;
  if (choice.risk !== undefined) {
    const success =
      game.random() <
      Math.min(
        0.95,
        choice.risk +
          (game.permanent().luck || 0) +
          (run.levels.filter || 0) * 0.03,
      );
    effect = success ? choice.success : choice.failure;
    outcome += success ? " — success" : " — failed";
  }
  if (effect) {
    const negative =
      (effect.production || 1) < 1 ||
      (effect.manual || 1) < 1 ||
      (effect.auto || 1) < 1 ||
      (effect.cost || 1) > 1;
    run.effects.push({
      ...effect,
      left:
        effect.duration *
        (negative
          ? game.project.severity * (1 - (game.permanent().resilience || 0))
          : 1),
    });
  }
  if (choice.followup) run.followup = choice.followup;
  run.log.unshift(`${event.name}: ${outcome}`);
  run.log = run.log.slice(0, 8);
  run.pending = null;
  run.nextEvent = run.elapsed + game.project.eventEvery;
  return true;
}
