import { generateOffers } from "./project-generator.js";
import { projects } from "../../data/content.js";

export function offers(game) {
  if (!game.state.offers.length)
    game.state.offers = generateOffers(game.state, game.random);
  return game.state.offers.map((project) =>
    typeof project === "string"
      ? projects.find((template) => template.id === project)
      : project,
  );
}

export function start(game, id) {
  if (game.run && game.run.mode !== "complete") return false;
  const project = game.offers().find((project) => project.id === id);
  if (!project) return false;
  startRun(game, project);
  return true;
}

export function restart(game) {
  if (!game.run || game.run.mode === "complete" || game.run.pending)
    return false;
  startRun(game, game.project);
  return true;
}

function startRun(game, project) {
  game.state.run = {
    project: project.templateId || project.id,
    projectSnapshot: structuredClone(project),
    mode: "running",
    wallet: game.permanent().starting || 0,
    produced: 0,
    elapsed: 0,
    levels: {},
    bonuses: [],
    effects: [],
    milestones: [],
    queue: [],
    pending: null,
    streak: 0,
    lastTap: -2,
    pumps: 0,
    manualWater: 0,
    autoWater: 0,
    eventCount: 0,
    nextEvent: project.eventEvery,
    followup: null,
    log: [],
    reward: 0,
  };
  game.state.offers = [];
}

export function equipmentLevels(run) {
  return Object.values(run?.levels ?? {}).reduce(
    (total, level) => total + level,
    0,
  );
}

export function remainingObjectives(run, project) {
  return {
    pumps: Math.max(0, (project.minPumps ?? 0) - run.pumps),
    upgrades: Math.max(0, (project.minUpgrades ?? 0) - equipmentLevels(run)),
  };
}

export function objectiveMet(run, project) {
  const { pumps, upgrades } = remainingObjectives(run, project);
  return pumps === 0 && upgrades === 0;
}

export function complete(game) {
  const run = game.run;
  if (
    !run ||
    run.mode === "complete" ||
    run.pending ||
    run.queue.length ||
    run.produced < game.project.goal ||
    !game.objectiveMet()
  )
    return false;
  run.mode = "complete";
  run.reward = game.project.kp + (game.permanent().kp || 0);
  game.state.points += run.reward;
  game.state.completed++;
  game.state.offers = [];
  game.state.history.unshift({
    project: run.project,
    expedition: game.project.id,
    time: run.elapsed,
    water: run.produced,
    kp: run.reward,
  });
  game.state.history = game.state.history.slice(0, 30);
  run.pending = { type: "complete" };
  run.effects = [];
  return true;
}
