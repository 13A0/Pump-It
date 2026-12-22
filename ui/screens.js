import { rewards, skills, events } from "../data/content.js";
import { fmt, time } from "./format.js";

function skillStatus(skill, owned, missing, points) {
  if (owned) return "✓ Unlocked";
  if (missing) return "Requires " + skills.find((s) => s.id === missing).name;
  const availability =
    points >= skill.cost ? "Available" : "Save more knowledge";
  return skill.cost + " KP · " + availability;
}

export function createScreens({
  game,
  dialog,
  audio,
  render,
  notice,
  persist,
  dismiss,
}) {
  const scene = document.getElementById("scene");

  function showDecision(pending) {
    if (pending.type === "milestone") showMilestone(pending);
    else if (pending.type === "event") showEvent(pending);
    else showResults();
  }

  function showMilestone(pending) {
    audio.play("milestone");
    dialog.choices({
      eyebrow: `${pending.percent}% MILESTONE / FIELD UPGRADE`,
      title: "A little extra momentum.",
      description:
        "The community is growing. Choose one free upgrade for this expedition.",
      items: pending.choices.map((id) =>
        rewards.find((reward) => reward.id === id),
      ),
      onConfirm: (id) => {
        if (game.chooseReward(id)) {
          notice("Milestone upgrade installed. Keep the water flowing!");
          dismiss();
        }
      },
    });
  }

  function showEvent(pending) {
    const event = events.find((event) => event.id === pending.id);
    dialog.choices({
      eyebrow: event.category.toUpperCase(),
      title: event.name,
      description: event.description,
      items: event.choices.map((choice, index) => {
        const price = game.eventCost(choice);
        const locked =
          choice.skill && !game.state.skills.includes(choice.skill);
        const costLabel = choice.cost ? `Cost: ${fmt(price)} L · ` : "";
        const availability = locked
          ? `Requires ${skills.find((skill) => skill.id === choice.skill).name}`
          : `Available: ${fmt(game.run.wallet)} L`;
        return {
          id: index,
          name: choice.name,
          description: choice.description,
          meta: costLabel + availability,
          disabled: game.run.wallet < price || locked,
        };
      }),
      onConfirm: (id) => {
        if (game.chooseEvent(id)) {
          notice(game.run.log[0]);
          dismiss();
        }
      },
    });
  }

  function showResults() {
    const run = game.run;
    audio.play("complete");
    scene.classList.add("celebrate");
    dialog.show(
      `<div class="results-symbol" aria-hidden="true">✦</div>
      <p class="eyebrow">PROJECT COMPLETE / CLEAN WATER IS FLOWING</p>
      <h2>A community. A new beginning.</h2>
      <p>${game.project.location} has a reliable water supply. Your knowledge carries forward.</p>
      <div class="result-grid">
        <div><strong>+${run.reward} KP</strong><small>Permanent knowledge earned</small></div>
        <div><strong>${time(run.elapsed)}</strong><small>Active expedition time</small></div>
        <div><strong>${fmt(run.produced)} L</strong><small>Total water contributed</small></div>
        <div><strong>${game.equipmentLevels}</strong><small>Equipment levels acquired</small></div>
        <div><strong>${run.eventCount}</strong><small>Events encountered</small></div>
        <div><strong>${run.bonuses.length}</strong><small>Milestone decisions</small></div>
      </div>
      <p>By hand: ${fmt(run.manualWater)} L · By machine: ${fmt(run.autoWater)} L</p>
      <div class="dialog-actions"></div>`,
    );
    const actions = dialog.body.querySelector(".dialog-actions");
    actions.append(
      dialog.button("Explore permanent skills", () => showSkills("complete")),
      dialog.button("Choose next expedition →", showProjects),
    );
  }

  function showProjects() {
    const offers = game.offers();
    persist();
    dialog.choices({
      eyebrow: `EXPEDITION ${game.state.completed + 1} / CHOOSE ONE OF THREE`,
      title: "Where will you make a difference?",
      description:
        "Each success raises the water target. Objectives and conditions vary independently. Knowledge stays; temporary progress resets.",
      items: offers.map((project) => ({
        id: project.id,
        name: project.name,
        description: `${project.location}. ${project.description}`,
        meta: `${project.difficulty.toUpperCase()} · ${fmt(project.goal)} L · ${project.kp + (game.permanent().kp || 0)} KP<br>${project.condition}<br>Objective: ${project.objective}`,
      })),
      onConfirm: (id) => {
        if (game.start(id)) {
          scene.classList.remove("celebrate");
          notice(
            "Expedition underway. Pump or press Space to get water flowing.",
          );
          dismiss();
        }
      },
      extra: (actions) =>
        actions.append(
          dialog.button(
            "Permanent skill tree",
            () => showSkills("projects"),
            false,
            "secondary",
          ),
        ),
    });
    render();
  }

  function showSkills(back = "game") {
    dialog.show(
      `<p class="eyebrow">PERMANENT PROGRESSION / ${game.state.points} KNOWLEDGE POINTS</p>
      <h2>Good ideas travel further.</h2>
      <p>Follow a branch, or combine disciplines. Skills apply immediately and stay with you across expeditions.</p>
      <p class="input-hint">Release controls before choosing a skill.</p>
      <div class="skill-tree"></div>
      <div class="dialog-actions"></div>`,
    );
    const tree = dialog.body.querySelector(".skill-tree");
    for (const branch of [...new Set(skills.map((skill) => skill.branch))]) {
      const column = document.createElement("section");
      column.className = "skill-branch";
      const heading = document.createElement("h3");
      heading.textContent = branch;
      column.append(heading);
      for (const skill of skills.filter((skill) => skill.branch === branch)) {
        const owned = game.state.skills.includes(skill.id);
        const missingRequirement = skill.requires.find(
          (id) => !game.state.skills.includes(id),
        );
        const locked = Boolean(missingRequirement);
        const button = dialog.button(
          "",
          () => showSkillUnlock(skill, back),
          owned || locked || game.state.points < skill.cost,
          `skill-node ${owned ? "owned" : ""}`,
        );
        const status = skillStatus(
          skill,
          owned,
          missingRequirement,
          game.state.points,
        );
        button.innerHTML = `<strong>${skill.name}</strong>
        <span>${skill.description}</span>
        <small>${status}</small>`;
        column.append(button);
      }
      tree.append(column);
    }
    dialog.body.querySelector(".dialog-actions").append(
      dialog.button(
        back === "game"
          ? "Return to expedition"
          : "Back to expedition planning",
        () => {
          if (back === "complete") {
            showResults();
          } else if (back === "projects") showProjects();
          else dismiss();
        },
      ),
    );
    render();
  }

  function showSkillUnlock(skill, back) {
    dialog.choices({
      eyebrow: `${skill.branch.toUpperCase()} / PERMANENT SKILL`,
      title: skill.name,
      description: skill.description,
      items: [
        {
          id: skill.id,
          name: `Unlock for ${skill.cost} KP`,
          description: `You have ${game.state.points} KP. This bonus persists through every future expedition.`,
        },
      ],
      onConfirm: (id) => {
        if (game.unlock(id)) {
          audio.play("purchase");
          persist();
          showSkills(back);
        }
      },
      extra: (actions) =>
        actions.append(
          dialog.button(
            "Back to tree",
            () => showSkills(back),
            false,
            "secondary",
          ),
        ),
    });
  }

  function showHelp() {
    dialog.show(
      `<p class="eyebrow">YOUR FIELD GUIDE</p>
      <h2>Make every drop count.</h2>
      <ol class="guide">
        <li>Pump water by clicking the yellow button or pressing <b>Space</b>. Pump five times with less than 1.2 seconds between pumps to build a ×1.5 streak.</li>
        <li><b>Available water</b> buys equipment. <b>Contributed water</b> only increases. Equipment is temporary; experiment with combinations.</li>
        <li>At 25%, 50% and 75%, select a free upgrade, then confirm it. All decisions pause production and timers.</li>
        <li>Events change production or equipment costs. Read the trade-offs. Negative effects expire during active play; there is no game-over.</li>
        <li>Fill the target and finish the field objective to earn permanent KP. Spend it in four connected skill branches, then choose a new expedition.</li>
        <li>Projects can be replayed. Easy options stay gentler than the other offers, but all tiers grow with each completed expedition. Saves include your current run and pending choices.</li>
      </ol>
      <p>Press P to pause. Hidden tabs pause automatically; there is no offline production. Manual rate excludes combo and critical bonuses.</p>
      <div class="dialog-actions"></div>`,
    );
    dialog.body
      .querySelector(".dialog-actions")
      .append(dialog.button("Back to the field", dismiss));
    render();
  }

  function showRestart() {
    if (!game.run || game.run.mode === "complete" || dialog.element.open)
      return;
    dialog.choices({
      eyebrow: "START AGAIN / KEEP YOUR KNOWLEDGE",
      title: "A fresh start?",
      description:
        "Restart with your permanent skills and knowledge. Contributed water, equipment and temporary effects reset.",
      items: [
        {
          id: "restart",
          name: "Restart this expedition",
          description: "Return to the same community with a fresh setup.",
        },
      ],
      onConfirm: () => {
        if (!game.restart()) return;
        notice("Expedition restarted. Your permanent skills are active.");
        dismiss();
      },
      extra: (actions) =>
        actions.append(
          dialog.button("Keep playing", dismiss, false, "secondary"),
        ),
    });
    render();
  }
  return { showDecision, showProjects, showSkills, showHelp, showRestart };
}
