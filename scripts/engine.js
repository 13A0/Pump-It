import {
  streakLength,
  projects as projectDefinitions,
  milestonePercentages,
} from "../data/content.js";
import * as production from "./systems/production.js";
import * as progression from "./systems/progression.js";
import * as projects from "./systems/projects.js";
import * as events from "./systems/events.js";

const EPSILON = 1e-8;
const STREAK_SECONDS = 1.2;

function expireBonuses(run) {
  if (run.elapsed - run.lastTap >= STREAK_SECONDS - EPSILON) run.streak = 0;
  if (run.effects.some((effect) => effect.left <= EPSILON)) {
    run.effects = run.effects.filter((effect) => effect.left > EPSILON);
  }
}

// End the step before any timer can change production or interrupt play.
function timeUntilChange(run) {
  let seconds = run.nextEvent - run.elapsed;
  if (run.streak) {
    seconds = Math.min(seconds, run.lastTap + STREAK_SECONDS - run.elapsed);
  }
  for (const effect of run.effects) seconds = Math.min(seconds, effect.left);
  return seconds;
}

function nextWaterTarget(game) {
  const run = game.run;
  const milestone = milestonePercentages[run.milestones.length];
  if (milestone) return (game.project.goal * milestone) / 100;
  return run.produced < game.project.goal ? game.project.goal : Infinity;
}

// Fractional gains can leave a whole liter or a 25% milestone just out of reach.
function addWater(total, amount) {
  const sum = total + amount;
  const nearestQuarter = Math.round(sum * 4) / 4;
  return nearestQuarter > total && Math.abs(sum - nearestQuarter) < 1e-9
    ? nearestQuarter
    : sum;
}

export const fresh = () => ({
  version: 2,
  points: 0,
  completed: 0,
  legacy: 0,
  skills: [],
  history: [],
  run: null,
  offers: [],
  recentProjects: [],
});

export class Game {
  constructor(state = fresh(), random = Math.random) {
    this.state = state;
    this.random = random;
    // A restored run may already qualify without another pump or purchase.
    this.check();
  }

  get run() {
    return this.state.run;
  }

  get project() {
    return (
      this.run?.projectSnapshot ||
      projectDefinitions.find((p) => p.id === this.run?.project)
    );
  }

  permanent() {
    return progression.permanent(this);
  }

  offers() {
    return projects.offers(this);
  }

  restart() {
    return projects.restart(this);
  }

  start(id) {
    return projects.start(this, id);
  }

  get blocked() {
    return !this.run || this.run.mode !== "running" || !!this.run.pending;
  }

  rates() {
    return production.rates(this);
  }

  cost(id) {
    return production.cost(this, id);
  }

  buy(id) {
    if (this.blocked) return false;
    const price = this.cost(id);
    if (this.run.wallet < price) return false;
    this.run.wallet -= price;
    this.run.levels[id] = (this.run.levels[id] || 0) + 1;
    this.check();
    return true;
  }

  unlock(id) {
    return progression.unlock(this, id);
  }

  get equipmentLevels() {
    return projects.equipmentLevels(this.run);
  }

  get comboMultiplier() {
    return this.run?.streak >= streakLength
      ? 1.5 + (this.permanent().combo || 0)
      : 1;
  }

  pump() {
    if (this.blocked) return null;
    const run = this.run;
    run.streak =
      run.elapsed - run.lastTap < STREAK_SECONDS - EPSILON
        ? Math.min(streakLength, run.streak + 1)
        : 1;
    run.lastTap = run.elapsed;
    run.pumps++;
    const crit = this.random() < (this.permanent().crit || 0);
    const amount = this.rates().tap * this.comboMultiplier * (crit ? 3 : 1);
    this.add(amount, "manual");
    return { amount, crit };
  }

  add(amount, source) {
    const run = this.run;
    if (this.blocked || !Number.isFinite(amount) || amount <= 0) return;
    const counter = source === "manual" ? "manualWater" : "autoWater";
    run.wallet = addWater(run.wallet, amount);
    run.produced = addWater(run.produced, amount);
    run[counter] = addWater(run[counter], amount);
    this.check();
  }

  check() {
    return progression.check(this);
  }

  objectiveMet() {
    return !!this.run && projects.objectiveMet(this.run, this.project);
  }

  chooseReward(id) {
    return progression.chooseReward(this, id);
  }

  triggerEvent(id) {
    return events.triggerEvent(this, id);
  }

  eventCost(choice) {
    return events.eventCost(this, choice);
  }

  chooseEvent(index) {
    if (!events.chooseEvent(this, index)) return false;
    this.check();
    return true;
  }

  queueDueEvent() {
    return events.queueDueEvent(this, EPSILON);
  }

  tick(dt) {
    if (this.blocked || !Number.isFinite(dt) || dt <= 0) return;
    const run = this.run;
    expireBonuses(run);
    if (this.queueDueEvent()) return;
    let remaining = Math.min(dt, 1);
    while (remaining > EPSILON && !this.blocked) {
      const rate = this.rates().auto;
      const waterLeft = nextWaterTarget(this) - run.produced;
      const targetTime = rate > 0 ? waterLeft / rate : Infinity;
      const step = Math.min(remaining, timeUntilChange(run), targetTime);

      run.elapsed += step;
      remaining -= step;
      for (const effect of run.effects) effect.left -= step;
      expireBonuses(run);
      // An earned milestone or completion takes priority over a simultaneous event.
      this.add(step === targetTime ? waterLeft : rate * step, "auto");
      this.queueDueEvent();
    }
  }

  complete() {
    return projects.complete(this);
  }
}
