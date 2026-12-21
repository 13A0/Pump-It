import { events } from "../../data/content.js";

const regularEvents = events.filter((event) => !event.followupOnly);

export function queueDueEvent(game, tolerance) {
  if (game.blocked || game.run.elapsed + tolerance < game.run.nextEvent)
    return false;
  const run = game.run;
  const id =
    run.followup ||
    regularEvents[Math.floor(game.random() * regularEvents.length)].id;
  run.followup = null;
  return game.triggerEvent(id);
}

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

function successChance(game, choice) {
  const luck = game.permanent().luck || 0;
  const filterBonus = (game.run.levels.filter || 0) * 0.03;
  return Math.min(0.95, choice.risk + luck + filterBonus);
}

function effectDuration(game, effect) {
  const negative =
    (effect.production || 1) < 1 ||
    (effect.manual || 1) < 1 ||
    (effect.auto || 1) < 1 ||
    (effect.cost || 1) > 1;

  if (!negative) return effect.duration;
  const resilience = game.permanent().resilience || 0;
  return effect.duration * (game.project.severity * (1 - resilience));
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
    const success = game.random() < successChance(game, choice);
    effect = success ? choice.success : choice.failure;
    outcome += success ? " — success" : " — failed";
  }
  if (effect) {
    run.effects.push({ ...effect, left: effectDuration(game, effect) });
  }
  if (choice.followup) run.followup = choice.followup;
  run.log.unshift(`${event.name}: ${outcome}`);
  run.log = run.log.slice(0, 8);
  run.pending = null;
  run.nextEvent = run.elapsed + game.project.eventEvery;
  return true;
}
