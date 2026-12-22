# Pump It!

Build a clean-water supply for a community, one pump at a time. Spend water on equipment, respond to field events, and earn knowledge points (KP) to improve future expeditions.

Pump It! is an independent educational browser game featuring charity: water branding. Water amounts and project outcomes are fictional.

## Quick start

With Node.js 20 or newer, run this command from the project root.

```sh
npm start
```

Open [http://127.0.0.1:5173](http://127.0.0.1:5173). Press **Ctrl+C** in the terminal to stop the server.

The game needs no build step or runtime packages. Use the local server because browsers restrict ES modules when you open `index.html` directly. For static hosting, publish `index.html` alongside `assets/`, `data/`, `img/`, `scripts/`, `styles/`, and `ui/`. Keep their relative paths intact.

## How to play

1. **Choose an expedition.** Compare the water targets, field objectives, and conditions on the Easy, Medium, and Hard cards. Select a card and confirm.
2. **Pump water.** Make five pumps with less than 1.2 seconds between each pair to earn a ×1.5 streak. Keep pumping to maintain it.
3. **Buy equipment.** Spending reduces **Available to spend** while **Water contributed** keeps growing. For example, the first solar array adds 8 L per second before modifiers. A storage battery increases automation by 12% per solar level.
4. **Choose rewards and handle events.** At 25%, 50%, and 75% of the target, choose one of three free rewards. A large gain queues every milestone it crosses. Events can change prices, affect production, or lead to follow-up decisions.
5. **Finish every objective.** The percentage tracks water only. Under the meter, the game shows how many more pumps or equipment levels you need. Buying another level of the same item counts. There’s no minimum time to finish.
6. **Invest your KP.** The skill tree has 12 permanent skills across manual pumping, engineering, research, and project management. Equipment, milestone rewards, and temporary effects reset for each new expedition.

### Controls

| Action                      | Mouse or touch                     | Keyboard                                                                       |
| --------------------------- | ---------------------------------- | ------------------------------------------------------------------------------ |
| Pump                        | Click or tap **Pump water**        | Press **Space** on the playfield or **Enter** or **Space** on the focused pump |
| Pause or resume             | Select **Pause** or **Resume**     | Press **P**                                                                    |
| Make a decision             | Select an option, then **Confirm** | Use **Tab** to move and **Enter** or **Space** to activate each button         |
| Restart the same expedition | Select **Restart** and confirm     | Tab to **Restart** and follow the prompts                                      |

Dialogs pause the game. Release held controls and wait briefly for the buttons to activate. You can switch options until you confirm. **Escape** cannot skip a required decision.

Sound starts off. Use **Sound off** to enable it. The game respects your device’s reduced-motion setting.

## Saves and recovery

The game stores progress in the browser’s `localStorage` under `pump-it-v2`. It saves every three seconds during play and when you make purchases, open or resolve decisions, change tab visibility, or leave the page. An abrupt shutdown can lose the last unsaved interval.

| What you see                                         | What to do                                                                                                             |
| ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| The game is paused after switching tabs or reloading | Resolve any pending decision, then select **Resume**. Time and production stop while hidden, paused, or in a menu.     |
| The same expedition choices appear again             | Saved offers and active projects keep their original targets and conditions. Complete an expedition to get a new set.  |
| Progress appears missing                             | Check the browser profile, protocol, hostname, and port. For example, `localhost` and `127.0.0.1` have separate saves. |
| **Saving unavailable**                               | Keep the tab open and check browser storage permissions. The game retries failed writes.                               |

If no v2 save exists, the game imports points, completed projects, and permanent pump boosts from `pump-it-progress` and leaves that key intact. If a save fails validation, the game displays a notice and starts fresh. Subsequent saves can overwrite the invalid data.

## Development

Install the development tools from the lockfile, then run the checks.

```sh
npm ci
npm test
npm run test:browser
npm run format:check
```

- [Node tests](tests/game.test.js) cover production timing, skill prerequisites, events, objectives, rewards, target rounding, restarts, and save recovery.
- [Playwright tests](tests/browser/game.spec.js) cover keyboard input, touch controls in an emulated phone viewport, paused reloads, automatic milestone recovery, and expedition completion.
- `npm run format:check` checks formatting without editing files. `npm run format` applies Prettier.

Playwright starts the local server automatically or reuses one on port 5173. The default configuration uses installed Microsoft Edge. To use bundled Chromium, remove `channel: "msedge"` from [playwright.config.js](playwright.config.js) and run `npx playwright install chromium`.

### Where to make changes

| Area                                        | Files                                                                                                                                                                  |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Layout and responsive styles                | [index.html](index.html), [game.css](styles/game.css)                                                                                                                  |
| Browser input, game loop, and saving        | [main.js](scripts/main.js), [save.js](scripts/save.js)                                                                                                                 |
| Game state and simulation                   | [engine.js](scripts/engine.js), [gameplay systems](scripts/systems/)                                                                                                   |
| Dashboard, menus, and confirmation controls | [game-view.js](ui/game-view.js), [screens.js](ui/screens.js), [dialog.js](ui/dialog.js)                                                                                |
| Equipment, rewards, skills, and events      | [content.js](data/content.js)                                                                                                                                          |
| Locations, difficulty, and generation       | [project-archetypes.js](data/project-archetypes.js), [project-generation.js](data/project-generation.js), [project-generator.js](scripts/systems/project-generator.js) |
| Artwork, animation, and audio               | [asset manifest](data/assets.js), [asset loader](scripts/assets.js)                                                                                                    |

The simulation advances by at most one second per frame. It stops at effect expirations, streak changes, events, milestones, and completion boundaries. The dashboard refreshes up to 10 times per second during automatic production and immediately after player actions.

### Expedition progression

| Difficulty | Starting target | Base KP | Minimum event interval |
| ---------- | --------------: | ------: | ---------------------: |
| Easy       |         1,000 L |       1 |                   32 s |
| Medium     |         3,000 L |       3 |                   20 s |
| Hard       |         6,000 L |       5 |                   20 s |

Each completion adds 14% of the tier’s **original** target. Round the result up to the nearest 25 L. For example, Easy starts at 1,000 L, rises to 1,150 L after one completion, and reaches 1,700 L after five. Each tier also gains 1 KP every four completions.

- Coastal locations unlock after two completions. Wetlands require the **Go further** skill.
- Manual and equipment objectives cap at 200 pumps and 12 equipment levels. Medium and Hard can combine two conditions after six completions.
- Project conditions keep manual production at or above 70% and automation at or above 65%. Equipment markup caps at 35% and incident duration at ×1.65. Temporary event effects can change these rates.
- Each set uses three distinct locations. The generator tries to avoid the last 18 location, objective, and condition combinations. If it runs out, it reuses the least recent eligible combination.

### Adding content safely

Keep IDs stable across releases. Saved games refer to them. The game validates generated projects against their original definitions, including display text and numeric requirements. Provide a migration before changing definitions used by existing saves. Keep the legacy `projects` export in `data/content.js` intact.

- **Locations and rules.** Add locations in `data/project-archetypes.js` and keep at least three available from the start. Define objectives and weighted conditions separately in `data/project-generation.js`. Set `growthPercent` as a whole percentage. New objective types also need generation, display, and completion logic.
- **Equipment and rewards.** Production effects use `tap`, `auto`, `power`, and `synergy`. A reward can also add `wallet` for spendable water. Keep at least three distinct rewards available.
- **Skills.** Set the branch, KP cost, prerequisite IDs in `requires`, and a supported effect. The tree displays branches in declaration order.
- **Events.** Set `cost` as a fraction of the target. Use `skill` to gate a choice, `risk` for success and failure outcomes, or `followup` to schedule another event. Mark follow-up-only events with `followupOnly`. Always include a free choice that requires no skill.

### Artwork and audio

The game bundles Press Start 2P and VT323 with their licenses in [assets/fonts/](assets/fonts/). Update [data/assets.js](data/assets.js) to replace sprites and sound cues. The pump supports a static image, a list of animation frames, or a rectangular sprite sheet. Keep the 100×88 aspect ratio for each frame.

```js
const pump = {
  src: "assets/pixel/pump-0.svg",
  animation: {
    frames: ["assets/pixel/pump-0.svg", "assets/pixel/pump-1.svg"],
    fps: 16,
  },
};
```

For a sprite sheet, replace `frames` with `sheet`, `columns`, and `count`. Use equal-sized frames. For audio, set a cue to a WAV, MP3, or OGG path, or use `null` to disable it. Assign a file to `music` for looping playback.

The following commands **overwrite generated files** in `assets/pixel/` and `assets/audio/`. Run them only when rebuilding the bundled assets.

```sh
node scripts/build-pixel-art.js
node scripts/build-audio.js
```
