import { skills, rewards, milestonePercentages } from "../../data/content.js";

export function permanent(game) {
  const result = {};
  for (const skill of skills) {
    if (!game.state.skills.includes(skill.id)) continue;
    for (const [key, value] of Object.entries(skill.effect))
      result[key] = (result[key] || 0) + value;
  }
  return result;
}

export function unlock(game, id) {
  const skill = skills.find((skill) => skill.id === id);
  if (
    !skill ||
    game.state.skills.includes(id) ||
    game.state.points < skill.cost ||
    !skill.requires.every((id) => game.state.skills.includes(id))
  )
    return false;
  game.state.points -= skill.cost;
  game.state.skills.push(id);
  return true;
}

function rewardChoices(random) {
  const ids = rewards.map((reward) => reward.id);
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }

  return ids.slice(0, 3);
}

export function check(game) {
  const run = game.run;
  for (const percent of milestonePercentages) {
    if (
      run.produced >= (game.project.goal * percent) / 100 &&
      !run.milestones.includes(percent)
    ) {
      run.milestones.push(percent);
      run.queue.push(percent);
    }
  }
  if (!run.pending && run.queue.length) {
    const percent = run.queue.shift();
    run.pending = {
      type: "milestone",
      percent,
      choices: rewardChoices(game.random),
    };
  }
  if (!run.pending && run.produced >= game.project.goal && game.objectiveMet())
    game.complete();
}

export function chooseReward(game, id) {
  const run = game.run;
  if (run?.pending?.type !== "milestone" || !run.pending.choices.includes(id))
    return false;
  run.bonuses.push(id);
  run.wallet += rewards.find((reward) => reward.id === id).effect.wallet || 0;
  run.pending = null;
  game.check();
  return true;
}
