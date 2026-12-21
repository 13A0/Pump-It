import { projectArchetypes as projects } from "../../data/project-archetypes.js";
import {
  projectTiers,
  projectObjectives,
  projectConditions,
  generationRules as rules,
} from "../../data/project-generation.js";
const pick = (items, random) =>
  items[
    Math.min(items.length - 1, Math.max(0, Math.floor(random() * items.length)))
  ];
const round = (n) => Math.round(n * 100) / 100;

function waterGoal(base, stage) {
  // Calculate in hundredths of a liter so exact 25 L steps stay exact.
  const hundredths = base * (100 + rules.growthPercent * stage);
  return Math.ceil(hundredths / 2500) * 25;
}

export const signature = (project) =>
  `${project.templateId}|${project.objectiveId}|${project.conditionIds.join("+")}`;
export function buildProject(
  template,
  tierIndex,
  stage,
  objective,
  conditions,
  goal = waterGoal(projectTiers[tierIndex].goal, stage),
) {
  const sortedConditions = [...conditions].sort((a, b) =>
    a.id.localeCompare(b.id),
  );
  const tier = projectTiers[tierIndex];
  const ids = sortedConditions.map((condition) => condition.id);
  const modifiers = { manual: 1, auto: 1, cost: 1, eventEvery: 1, severity: 1 };
  for (const condition of sortedConditions) {
    for (const [key, value] of Object.entries(condition.effect)) {
      modifiers[key] *= value;
    }
  }
  const minPumps = ["manual", "both"].includes(objective.kind)
    ? Math.min(200, 16 + tierIndex * 8 + stage * 3)
    : 0;
  const minUpgrades = ["equipment", "both"].includes(objective.kind)
    ? Math.min(12, 2 + tierIndex + Math.floor(stage / 4))
    : 0;
  const manual = round(Math.max(0.7, modifiers.manual));
  const auto = round(Math.max(0.65, modifiers.auto));
  const cost = round(Math.min(1.35, modifiers.cost));
  const eventEvery = round(
    Math.max(
      tierIndex === 0 ? 32 : 20,
      (tier.eventEvery * modifiers.eventEvery) /
        (1 + 0.015 * Math.min(stage, 30)),
    ),
  );
  const severity = round(
    Math.min(
      1.65,
      tier.severity * modifiers.severity + 0.01 * Math.min(stage, 30),
    ),
  );
  const requirements = [`Deliver ${goal.toLocaleString("en-US")} L`];
  if (minPumps) requirements.push(`make ${minPumps} manual pumps`);
  if (minUpgrades) requirements.push(`install ${minUpgrades} equipment levels`);
  const changes = [];
  for (const [name, value] of [
    ["manual", manual],
    ["automation", auto],
    ["equipment cost", cost],
  ])
    if (value !== 1)
      changes.push(
        `${value > 1 ? "+" : ""}${Math.round((value - 1) * 100)}% ${name}`,
      );
  return {
    id: `expedition-${stage}-${tierIndex}-${template.id}-${objective.id}-${ids.join("-")}`,
    templateId: template.id,
    stage,
    tierIndex,
    objectiveId: objective.id,
    conditionIds: ids,
    name: template.name,
    location: template.location,
    description: template.description,
    color: template.color,
    difficulty: tier.name,
    goal,
    kp: tier.kp + Math.floor(stage / 4),
    manual,
    auto,
    cost,
    eventEvery,
    severity,
    minPumps,
    minUpgrades,
    objective: requirements.join(" + "),
    condition: `${sortedConditions.map((condition) => condition.name).join(" + ")} · ${changes.join(" · ") || "standard production"} · events every ${eventEvery}s · incident duration ×${severity}`,
  };
}

function eligibleConditions(stage, tierIndex, level) {
  const budget = Math.min(4, Math.max(1, Math.floor(stage / 3) + tierIndex));
  const available = projectConditions.filter(
    (c) =>
      c.minLevel <= level &&
      c.weight <= budget &&
      (level === 0 ? c.id === "stable" : c.id !== "stable"),
  );

  if (stage >= rules.secondConditionAt && tierIndex > 0) {
    const pairs = [];
    for (let i = 0; i < available.length; i++)
      for (let j = i + 1; j < available.length; j++)
        if (available[i].weight + available[j].weight <= budget)
          pairs.push([available[i], available[j]]);
    if (pairs.length) return pairs;
  }

  return available.map((condition) => [condition]);
}

// Avoid recent recipes first, then vary the conditions within this offer.
function chooseCandidate(candidates, recent, usedConditions, random) {
  const freshCandidates = candidates.filter((p) => !recent.has(signature(p)));
  if (freshCandidates.length) candidates = freshCandidates;
  else {
    const oldest = Math.min(...candidates.map((p) => recent.get(signature(p))));
    candidates = candidates.filter((p) => recent.get(signature(p)) === oldest);
  }
  const varied = candidates.filter(
    (p) => !usedConditions.has(p.conditionIds.join("+")),
  );
  if (varied.length) candidates = varied;
  if (!candidates.length)
    throw Error(
      "Project configuration must provide three eligible locations and valid objectives/conditions",
    );
  return pick(candidates, random);
}

export function generateOffers(state, random) {
  const stage = state.completed;
  const history = state.recentProjects || [];
  const usedLocations = new Set();
  const usedConditions = new Set();
  const recent = new Map(history.map((key, index) => [key, index]));
  const templates = projects.filter(
    (p) =>
      (!p.unlock || stage >= p.unlock) &&
      (!p.skill || state.skills.includes(p.skill)),
  );
  const offers = projectTiers.map((_, tierIndex) => {
    const level = stage + tierIndex * 2;
    const conditionSets = eligibleConditions(stage, tierIndex, level);
    const objectives = projectObjectives.filter(
      (o) => o.minLevel <= level && (level > 0 || o.id === "supply"),
    );
    const candidates = [];
    for (const template of templates.filter(
      (template) => !usedLocations.has(template.id),
    )) {
      for (const objective of objectives) {
        for (const conditions of conditionSets) {
          candidates.push({
            template,
            objective,
            conditions,
            templateId: template.id,
            objectiveId: objective.id,
            conditionIds: conditions.map((condition) => condition.id).sort(),
          });
        }
      }
    }
    const choice = chooseCandidate(candidates, recent, usedConditions, random);
    usedLocations.add(choice.templateId);
    usedConditions.add(choice.conditionIds.join("+"));
    return buildProject(
      choice.template,
      tierIndex,
      stage,
      choice.objective,
      choice.conditions,
    );
  });
  state.recentProjects = [...history, ...offers.map(signature)].slice(
    -rules.recentLimit,
  );
  return offers;
}

// Reconstruct trusted display strings and exact numeric requirements from a compact recipe.
export function validateGenerated(project) {
  const template = projects.find(
    (template) => template.id === project?.templateId,
  );
  const objective = projectObjectives.find(
    (objective) => objective.id === project?.objectiveId,
  );
  if (
    !template ||
    !objective ||
    !Number.isSafeInteger(project.stage) ||
    project.stage < 0 ||
    project.stage > 1e8 ||
    !Number.isInteger(project.tierIndex) ||
    !projectTiers[project.tierIndex] ||
    !Array.isArray(project.conditionIds) ||
    project.conditionIds.length < 1 ||
    project.conditionIds.length > 2 ||
    new Set(project.conditionIds).size !== project.conditionIds.length
  )
    throw Error("Invalid generated project");
  const conditions = project.conditionIds.map((id) =>
    projectConditions.find((c) => c.id === id),
  );
  if (conditions.some((c) => !c)) throw Error("Unknown project condition");
  const base = projectTiers[project.tierIndex].goal;
  // Early v2 saves sometimes rounded an exact 25 L step up by another 25 L.
  const oldGoal =
    Math.ceil((base * (1 + (rules.growthPercent / 100) * project.stage)) / 25) *
    25;
  const expected = buildProject(
    template,
    project.tierIndex,
    project.stage,
    objective,
    conditions,
    project.goal === oldGoal ? oldGoal : undefined,
  );
  if (
    Object.keys(expected).some(
      (key) => JSON.stringify(project[key]) !== JSON.stringify(expected[key]),
    )
  )
    throw Error("Project requirements were corrupted");
  return expected;
}
