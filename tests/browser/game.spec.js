import { test, expect } from "@playwright/test";
import { Game } from "../../scripts/engine.js";
import { KEY } from "../../scripts/save.js";

test("automatic milestones save immediately and restore the same choices", async ({
  page,
}) => {
  const game = new Game();
  game.start(game.offers()[0].id);
  game.add(248, "manual");
  game.buy("solar");
  await page.addInitScript(
    ({ key, state }) => {
      if (!localStorage.getItem(key))
        localStorage.setItem(key, JSON.stringify(state));
    },
    { key: KEY, state: game.state },
  );
  await page.goto("/");
  await page.locator("#pause").click();
  const choices = page.locator(".choice strong");
  await expect(choices).toHaveCount(3);
  const names = await choices.allTextContents();
  const saved = await page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key)),
    KEY,
  );
  expect(saved.run.pending.percent).toBe(25);
  await page.reload();
  await expect(choices).toHaveText(names);
  await chooseFirst(page);
  await expect(page.locator("#pump")).toBeDisabled();
  await expect(page.locator("#produced")).toHaveText("250");
});

async function chooseFirst(page) {
  const option = page.locator(".choice").first();
  await option.click();
  await expect(option).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: /^Confirm/ }).click();
}

test("keyboard input, held keys, guarded choices and paused reload", async ({
  page,
}) => {
  const start = new Date("2026-01-01T12:00:00Z");
  await page.clock.install({ time: start });
  await page.clock.pauseAt(new Date(start.getTime() + 60000));
  await page.goto("/");
  const option = page.locator(".choice").first();
  await expect(option).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog")).toBeVisible();
  await page.clock.runFor(800);
  await page.clock.resume();
  await expect(option).toBeEnabled();
  await option.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("dialog")).toBeVisible();
  await page.getByRole("button", { name: /^Confirm/ }).press("Enter");
  await page.locator("#pump").focus();
  await page.keyboard.down("Enter");
  await page.keyboard.down("Enter");
  await page.keyboard.up("Enter");
  await expect(page.locator("#produced")).toHaveText("10");
  await page.keyboard.press("Space");
  await expect(page.locator("#produced")).toHaveText("20");
  await page.keyboard.press("p");
  await expect(page.locator("#pump")).toBeDisabled();
  await page.reload();
  await expect(page.locator("#produced")).toHaveText("20");
  await page.locator("#pause").click();
  await expect(page.locator("#pump")).toBeEnabled();
});

test("finish a project, resolve queued rewards, and carry knowledge forward", async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      "pump-it-progress",
      JSON.stringify({ permanent: 500 }),
    ),
  );
  await page.goto("/");
  await chooseFirst(page);
  await page.locator("#pump").click();
  for (const percent of [25, 50, 75]) {
    await expect(page.locator("dialog")).toContainText(percent + "% MILESTONE");
    await chooseFirst(page);
  }
  await expect(page.locator("dialog")).toContainText("+1 KP");
  await page.getByText("Choose next expedition", { exact: false }).click();
  await chooseFirst(page);
  await expect(page.locator("#kp")).toHaveText("1");
  await expect(page.locator("#produced")).toHaveText("0");
  await expect(page.locator("#goal")).toHaveText("1,150");
});

test.describe("phone", () => {
  test.use({
    viewport: { width: 360, height: 740 },
    hasTouch: true,
    isMobile: true,
  });
  test("touch selection and restart fit the viewport", async ({ page }) => {
    await page.goto("/");
    const dialog = page.locator("dialog");
    expect(await dialog.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(
      0,
    );
    await page.locator(".choice").first().tap();
    await page.locator(".primary").tap();
    await page.locator("#pump").tap();
    await expect(page.locator("#produced")).toHaveText("10");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      ),
    ).toBe(0);
    await page.locator("#restart").tap();
    await chooseFirst(page);
    await expect(page.locator("#produced")).toHaveText("0");
  });
});
