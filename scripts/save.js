import { generationRules } from "../data/project-generation.js";
import { validateGenerated } from "./systems/project-generator.js";
import { objectiveMet } from "./systems/projects.js";
import { fresh } from "./engine.js";
import {
  streakLength,
  skills,
  projects,
  upgrades,
  rewards,
  events,
  milestonePercentages,
} from "../data/content.js";

export const KEY = "pump-it-v2";
const nonnegative = (n) => Number.isFinite(n) && n >= 0 && n <= 1e12;
const isCounterInteger = (n) => nonnegative(n) && Number.isSafeInteger(n);

function hasUniqueItems(items) {
  return Array.isArray(items) && new Set(items).size === items.length;
}

function sameItems(items, expected) {
  return (
    Array.isArray(items) &&
    items.length === expected.length &&
    items.every((item, index) => item === expected[index])
  );
}

function validSkills(ids) {
  if (!hasUniqueItems(ids)) return false;
  return ids.every((id) => {
    const skill = skills.find((skill) => skill.id === id);
    return skill && skill.requires.every((required) => ids.includes(required));
  });
}

function validateOffers(offers) {
  if (!Array.isArray(offers) || offers.length > 3)
    throw Error("Invalid project list");
  const ids = offers.map((offer) => {
    if (typeof offer !== "string") return validateGenerated(offer).id;
    if (!projects.some((project) => project.id === offer))
      throw Error("Unknown legacy project");
    return offer;
  });
  if (!hasUniqueItems(ids)) throw Error("Duplicate offers");
}

export function validate(state) {
  if (
    !state ||
    state.version !== 2 ||
    !isCounterInteger(state.points) ||
    !isCounterInteger(state.completed) ||
    !isCounterInteger(state.legacy) ||
    !validSkills(state.skills)
  )
    throw Error("Invalid progression");
  validateOffers(state.offers);
  if (!Array.isArray(state.history)) throw Error("Invalid project history");
  state.recentProjects ??= [];
  if (
    !Array.isArray(state.recentProjects) ||
    state.recentProjects.length > generationRules.recentLimit ||
    !state.recentProjects.every(
      (signature) => typeof signature === "string" && signature.length < 200,
    )
  )
    throw Error("Invalid generation history");
  if (state.run !== null) validateRun(state.run);

  return state;
}

function validateProject(run) {
  if (!run || !["running", "paused", "complete"].includes(run.mode))
    throw Error("Invalid project");
  const snapshot = run.projectSnapshot;
  if (snapshot?.templateId) {
    if (snapshot.templateId !== run.project) throw Error("Mismatched project");
    return validateGenerated(snapshot);
  }
  const legacy = projects.find((project) => project.id === run.project);
  if (
    !legacy ||
    (snapshot != null && JSON.stringify(snapshot) !== JSON.stringify(legacy))
  )
    throw Error("Invalid legacy project");
  return legacy;
}

function validateCounters(run) {
  for (const key of [
    "wallet",
    "produced",
    "elapsed",
    "manualWater",
    "autoWater",
    "nextEvent",
  ])
    if (!nonnegative(run[key])) throw Error("Invalid run counter");
  for (const key of ["pumps", "eventCount", "reward", "streak"])
    if (!isCounterInteger(run[key])) throw Error("Invalid integer counter");
  if (run.streak > streakLength) throw Error("Invalid streak");
  if (!Number.isFinite(run.lastTap) || run.lastTap > run.elapsed)
    throw Error("Invalid tap");
}

function validateRun(run) {
  const project = validateProject(run);
  validateCounters(run);
  if (
    !run.levels ||
    typeof run.levels !== "object" ||
    Array.isArray(run.levels) ||
    !Object.entries(run.levels).every(
      ([id, level]) =>
        upgrades.some((upgrade) => upgrade.id === id) &&
        isCounterInteger(level) &&
        level <= 100,
    )
  )
    throw Error("Invalid upgrades");
  if (
    !Array.isArray(run.bonuses) ||
    run.bonuses.length > milestonePercentages.length ||
    !run.bonuses.every((id) => rewards.some((b) => b.id === id))
  )
    throw Error("Invalid rewards");
  validateMilestones(run, project.goal);
  if (
    !Array.isArray(run.effects) ||
    run.effects.length > 30 ||
    !run.effects.every(
      (e) =>
        typeof e.name === "string" &&
        nonnegative(e.left) &&
        e.left <= 300 &&
        ["production", "auto", "manual", "cost"].every(
          (k) =>
            e[k] === undefined ||
            (Number.isFinite(e[k]) && e[k] > 0 && e[k] <= 10),
        ),
    )
  )
    throw Error("Invalid effects");
  if (
    !Array.isArray(run.log) ||
    !run.log.every((x) => typeof x === "string") ||
    (run.followup && !events.some((e) => e.id === run.followup))
  )
    throw Error("Invalid event history");
  validatePending(run);
  if (
    run.mode === "complete" &&
    (run.pending?.type !== "complete" ||
      run.produced < project.goal ||
      !objectiveMet(run, project))
  )
    throw Error("Invalid completion summary");
}

function validateMilestones(run, goal) {
  const reached = milestonePercentages.filter(
    (percent) => run.produced >= (goal * percent) / 100,
  );
  if (!sameItems(run.milestones, reached)) throw Error("Invalid milestones");

  // Each reached milestone is either claimed, on screen, or waiting in order.
  const unclaimed = reached.slice(run.bonuses.length);
  const choosing = run.pending?.type === "milestone";
  const hasUnclaimed = unclaimed.length > 0;
  if (
    run.bonuses.length > reached.length ||
    choosing !== hasUnclaimed ||
    (choosing && run.pending.percent !== unclaimed[0]) ||
    !sameItems(run.queue, unclaimed.slice(1))
  )
    throw Error("Inconsistent milestone rewards");
}

function validatePending(run) {
  if (!run.pending) return;
  const pending = run.pending;
  if (pending.type === "milestone") {
    if (
      !hasUniqueItems(pending.choices) ||
      pending.choices.length !== 3 ||
      !pending.choices.every((id) => rewards.some((b) => b.id === id))
    )
      throw Error("Invalid choice");
  } else if (pending.type === "event") {
    if (!events.some((e) => e.id === pending.id)) throw Error("Invalid event");
  } else if (pending.type !== "complete" || run.mode !== "complete")
    throw Error("Invalid dialog");
}

export function load(storage) {
  try {
    const raw = storage.getItem(KEY);
    if (raw)
      return {
        state: validate(JSON.parse(raw)),
        message: "Expedition restored.",
      };
    const old = JSON.parse(storage.getItem("pump-it-progress") || "null");
    const state = fresh();
    if (old) {
      state.points = isCounterInteger(old.points) ? old.points : 0;
      state.completed = isCounterInteger(old.completed) ? old.completed : 0;
      state.legacy = isCounterInteger(old.permanent) ? old.permanent : 0;
    }
    return {
      state,
      message: old
        ? "Original knowledge and permanent boosts imported."
        : "Your first drop is the beginning.",
    };
  } catch {
    return {
      state: fresh(),
      message: "Saved data could not be read. A fresh expedition is ready.",
    };
  }
}

export function save(storage, state) {
  return createSaveWriter(storage)(state);
}

// Cache only successful writes; storage failures remain retryable.
export function createSaveWriter(storage) {
  let previous = null;
  return (state) => {
    try {
      const serialized = JSON.stringify(state);
      if (serialized !== previous) {
        storage.setItem(KEY, serialized);
        previous = serialized;
      }
      return true;
    } catch {
      return false;
    }
  };
}
