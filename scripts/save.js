import { validateGenerated } from "./systems/project-generator.js";
import { fresh } from "./engine.js";
import {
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
export function validate(state) {
  if (
    !state ||
    state.version !== 2 ||
    !isCounterInteger(state.points) ||
    !isCounterInteger(state.completed) ||
    !isCounterInteger(state.legacy) ||
    !Array.isArray(state.skills) ||
    new Set(state.skills).size !== state.skills.length ||
    !state.skills.every((id) =>
      skills.some(
        (k) => k.id === id && k.requires.every((r) => state.skills.includes(r)),
      ),
    )
  )
    throw Error("Invalid progression");
  if (
    !Array.isArray(state.offers) ||
    state.offers.length > 3 ||
    new Set(state.offers.map((p) => (typeof p === "string" ? p : p?.id)))
      .size !== state.offers.length ||
    !state.offers.every((p) =>
      typeof p === "string"
        ? projects.some((t) => t.id === p)
        : !!validateGenerated(p),
    ) ||
    !Array.isArray(state.history)
  )
    throw Error("Invalid project list");
  state.recentProjects ??= [];
  if (
    !Array.isArray(state.recentProjects) ||
    state.recentProjects.length > 18 ||
    !state.recentProjects.every(
      (signature) => typeof signature === "string" && signature.length < 200,
    )
  )
    throw Error("Invalid generation history");
  if (state.run) validateRun(state.run);

  return state;
}
function validateRun(run) {
  if (run.projectSnapshot) {
    if (run.projectSnapshot.templateId) validateGenerated(run.projectSnapshot);
    else if (
      JSON.stringify(run.projectSnapshot) !==
      JSON.stringify(projects.find((p) => p.id === run.project))
    )
      throw Error("Invalid legacy project");
    if (
      (run.projectSnapshot.templateId || run.projectSnapshot.id) !== run.project
    )
      throw Error("Mismatched project");
  }
  if (
    (!run.projectSnapshot && !projects.some((p) => p.id === run.project)) ||
    !["running", "paused", "complete"].includes(run.mode)
  )
    throw Error("Invalid project");
  for (const key of [
    "wallet",
    "produced",
    "elapsed",
    "pumps",
    "manualWater",
    "autoWater",
    "eventCount",
    "nextEvent",
    "reward",
    "streak",
  ])
    if (!nonnegative(run[key])) throw Error("Invalid run counter");
  for (const key of ["pumps", "eventCount", "reward", "streak"])
    if (!isCounterInteger(run[key])) throw Error("Invalid integer counter");
  if (run.streak > 5) throw Error("Invalid streak");
  if (!Number.isFinite(run.lastTap) || run.lastTap > run.elapsed)
    throw Error("Invalid tap");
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
    run.bonuses.length > 3 ||
    !run.bonuses.every((id) => rewards.some((b) => b.id === id))
  )
    throw Error("Invalid rewards");
  if (
    !Array.isArray(run.milestones) ||
    new Set(run.milestones).size !== run.milestones.length ||
    !run.milestones.every((percent) =>
      milestonePercentages.includes(percent),
    ) ||
    !Array.isArray(run.queue) ||
    new Set(run.queue).size !== run.queue.length ||
    !run.queue.every((n) => run.milestones.includes(n))
  )
    throw Error("Invalid milestones");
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
  const pendingMilestone = run.pending?.type === "milestone" ? 1 : 0;
  if (
    run.bonuses.length + run.queue.length + pendingMilestone !==
    run.milestones.length
  )
    throw Error("Inconsistent milestone rewards");
  if (run.mode === "complete" && run.pending?.type !== "complete")
    throw Error("Missing completion summary");
}

function validatePending(run) {
  if (!run.pending) return;
  const pending = run.pending;
  if (pending.type === "milestone") {
    if (
      !run.milestones.includes(pending.percent) ||
      !Array.isArray(pending.choices) ||
      pending.choices.length !== 3 ||
      new Set(pending.choices).size !== pending.choices.length ||
      run.queue.includes(pending.percent) ||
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
  try {
    storage.setItem(KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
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
