import { test } from "node:test";
import assert from "node:assert/strict";
import { Game, fresh } from "../scripts/engine.js";
import { validate, load, createSaveWriter, KEY } from "../scripts/save.js";
import {
  buildProject,
  validateGenerated,
} from "../scripts/systems/project-generator.js";
import { projectArchetypes } from "../data/project-archetypes.js";
import {
  projectObjectives,
  projectConditions,
} from "../data/project-generation.js";

function start(project = "village") {
  const game = new Game({ ...fresh(), offers: [project] }, () => 0);
  assert.ok(game.start(project));
  return game;
}

function claimRewards(game) {
  for (const percent of [25, 50, 75]) {
    const { pending } = game.run;
    assert.equal(pending.percent, percent);
    validate(structuredClone(game.state));
    assert.ok(game.chooseReward(pending.choices[0]));
  }
}

test("large gains queue milestones before paying once", () => {
  const game = start();
  assert.equal(game.complete(), false);
  game.add(1000, "manual");
  assert.equal(game.complete(), false);
  assert.equal(game.pump(), null);
  assert.equal(game.buy("handle"), false);
  assert.equal(game.chooseReward("missing"), false);
  claimRewards(game);
  assert.equal(game.run.mode, "complete");
  assert.equal(game.complete(), false);
  assert.equal(game.state.points, 1);
  assert.equal(game.state.history.length, 1);
  validate(game.state);
});

test("equipment objectives stay open after reaching the target", () => {
  const game = start("mountain");
  game.add(3000, "manual");
  claimRewards(game);
  assert.equal(game.run.mode, "running");
  assert.ok(game.buy("handle"));
  assert.ok(game.buy("solar"));
  assert.equal(game.run.produced, 3000);
  assert.ok(game.run.wallet < 3000);
  assert.equal(game.run.mode, "complete");
  validate(game.state);
});

test("a fast expedition finishes exactly once with either field objective last", () => {
  const balanced = projectObjectives.find((item) => item.id === "balanced");
  const uphill = projectConditions.find((item) => item.id === "uphill");
  const project = buildProject(projectArchetypes[0], 2, 0, balanced, [uphill]);
  for (const pumpsLast of [true, false]) {
    const game = new Game({ ...fresh(), legacy: 4000, offers: [project] });
    game.start(project.id);
    game.pump();
    claimRewards(game);
    while (game.run.pumps < project.minPumps - 1) game.pump();
    for (let i = 1; i < project.minUpgrades; i++) assert.ok(game.buy("handle"));
    if (pumpsLast) assert.ok(game.buy("handle"));
    else game.pump();
    assert.equal(game.run.mode, "running");
    const restored = new Game(validate(structuredClone(game.state)));
    if (pumpsLast) restored.pump();
    else assert.ok(restored.buy("handle"));
    assert.equal(restored.run.elapsed, 0);
    assert.equal(restored.run.mode, "complete");
    assert.equal(restored.state.points, project.kp);
    assert.equal(restored.state.completed, 1);
    validate(restored.state);
  }
});

test("restoring a qualified run pays once, after any outstanding decision", () => {
  for (const pendingEvent of [true, false]) {
    const game = start();
    game.add(999, "manual");
    claimRewards(game);
    if (pendingEvent) game.triggerEvent("storm");
    Object.assign(game.run, {
      mode: "paused",
      produced: 1000,
      manualWater: 1000,
    });
    const restored = new Game(validate(structuredClone(game.state)));
    if (pendingEvent) {
      assert.equal(restored.state.points, 0);
      assert.ok(restored.chooseEvent(1));
    }
    assert.equal(restored.run.mode, "complete");
    const reloaded = new Game(validate(structuredClone(restored.state)));
    assert.equal(reloaded.state.points, 1);
    assert.equal(reloaded.state.history.length, 1);
  }
});

test("fractional production reaches the exact target without an extra pump", () => {
  const game = start();
  game.add(120, "manual");
  for (let i = 0; i < 100; i++) {
    game.add(8.8, "manual");
    if (game.run.pending?.type === "milestone")
      game.chooseReward(game.run.pending.choices[0]);
  }
  assert.equal(game.run.produced, 1000);
  assert.equal(game.run.mode, "complete");
  validate(game.state);
});

test("automation stops exactly at the milestone and freezes during decisions", () => {
  const game = start();
  game.add(248, "manual");
  game.buy("solar");
  game.tick(1);
  assert.equal(game.run.elapsed, 0.25);
  assert.equal(game.run.produced, 250);
  assert.equal(game.run.autoWater, 2);
  game.tick(1);
  assert.equal(game.run.elapsed, 0.25);
});

test("automatic completion wins a tie with a scheduled event", () => {
  const game = start();
  game.add(996, "manual");
  for (let i = 0; i < 3; i++) assert.ok(game.chooseReward("supplies"));
  assert.ok(game.buy("solar"));
  game.run.nextEvent = 0.5;
  game.tick(1);
  assert.equal(game.run.elapsed, 0.5);
  assert.equal(game.run.produced, 1000);
  assert.equal(game.run.pending.type, "complete");
  assert.equal(game.run.eventCount, 0);
});

test("streaks expire during active play only, including hybrid automation", () => {
  const game = start();
  game.state.points = 8;
  assert.equal(game.unlock("hybrid"), false);
  for (const id of ["engineer", "salvage", "hybrid"])
    assert.ok(game.unlock(id));
  assert.equal(game.unlock("hybrid"), false);
  game.add(120, "manual");
  game.buy("solar");
  for (let i = 0; i < 5; i++) game.pump();
  assert.equal(game.comboMultiplier, 1.5);
  game.run.mode = "paused";
  game.tick(1);
  game.run.mode = "running";
  game.tick(1);
  game.tick(1);
  assert.equal(game.comboMultiplier, 1);
  assert.equal(game.run.autoWater, 26);
});

test("storm follow-up is scheduled and paid choices require available water", () => {
  const game = start();
  game.triggerEvent("storm");
  assert.equal(game.chooseEvent(0), false);
  assert.ok(game.chooseEvent(1));
  assert.equal(game.rates().tap, 7);
  for (let i = 0; i < 48; i++) game.tick(1);
  assert.equal(game.rates().tap, 10);
  assert.equal(game.run.pending.id, "cleanup");
  assert.ok(game.chooseEvent(1));
  assert.equal(game.run.followup, null);
});

test("risk, skill gates and effect expiry apply at the correct time", () => {
  const game = start();
  game.add(140, "manual");
  game.buy("solar");
  game.triggerEvent("failure");
  assert.equal(game.chooseEvent(3), false);
  assert.equal(game.chooseEvent(0), false);
  assert.ok(game.chooseEvent(2));
  assert.equal(game.rates().tap, 13);
  game.run.effects[0].left = 0.25;
  game.tick(1);
  assert.equal(game.run.autoWater, 8.6);
  assert.equal(game.rates().tap, 10);
});

test("generation scales without rounding extra 25 L and preserves old v2 snapshots", () => {
  const game = new Game({ ...fresh(), completed: 5 }, () => 0);
  const offers = game.offers();
  assert.deepEqual(
    offers.map((p) => p.goal),
    [1700, 5100, 10200],
  );
  const old = structuredClone(offers[0]);
  old.goal = 1725;
  old.objective = old.objective.replace("1,700", "1,725");
  assert.deepEqual(validateGenerated(old), old);
  old.goal = 1750;
  assert.throws(() => validateGenerated(old));
});

test("offers and restarts preserve recipes while resetting temporary progress", () => {
  const game = new Game({ ...fresh(), completed: 7 }, () => 0.7);
  const offers = game.offers();
  assert.equal(new Set(offers.map((p) => p.templateId)).size, 3);
  assert.equal(offers[2].conditionIds.length, 2);
  const restored = new Game(validate(structuredClone(game.state)));
  assert.deepEqual(restored.offers(), offers);
  restored.start(offers[2].id);
  restored.pump();
  assert.ok(restored.restart());
  assert.deepEqual(restored.project, offers[2]);
  assert.equal(restored.run.produced, 0);
  validate(restored.state);
});

test("invalid milestones, missing decisions and future taps are rejected", () => {
  const game = start();
  game.add(800, "manual");
  for (const patch of [
    { queue: [75, 50] },
    { pending: null },
    { lastTap: 1 },
    { produced: 0 },
    { milestones: [75, 50, 25] },
  ]) {
    const copy = structuredClone(game.state);
    Object.assign(copy.run, patch);
    assert.throws(() => validate(copy));
  }
});

test("legacy migration, failed writes, duplicate writes and corrupted saves", () => {
  const data = new Map([
    [
      "pump-it-progress",
      JSON.stringify({ points: 4, completed: 2, permanent: 3 }),
    ],
  ]);
  let attempts = 0;
  const storage = {
    getItem: (key) => data.get(key),
    setItem(key, value) {
      if (++attempts === 1) throw Error("Unavailable");
      data.set(key, value);
    },
  };
  const { state } = load(storage);
  assert.deepEqual(state, { ...fresh(), points: 4, completed: 2, legacy: 3 });
  const save = createSaveWriter(storage);
  assert.equal(save(state), false);
  assert.ok(save(state));
  assert.ok(save(state));
  assert.equal(attempts, 2);
  assert.deepEqual(load(storage).state, state);
  data.set(KEY, "invalid");
  assert.deepEqual(load(storage).state, fresh());
});
