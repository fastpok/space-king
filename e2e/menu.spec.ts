import { expect, test } from "@playwright/test";
import { collectConsoleErrors, openMenu, type GameWindow } from "./helpers.js";

function isActive(page: import("@playwright/test").Page, key: string): Promise<boolean> {
  return page.evaluate(
    (sceneKey) => Boolean((window as unknown as GameWindow).__PHASER_GAME__?.scene.isActive(sceneKey)),
    key,
  );
}

test("menu renders and opens the rules screen", async ({ page }, testInfo) => {
  const errors = collectConsoleErrors(page);
  await openMenu(page);

  await expect(page.locator("canvas")).toBeVisible();
  await expect.poll(() => isActive(page, "MenuScene")).toBe(true);

  await page.evaluate(() => {
    const game = (window as unknown as GameWindow).__PHASER_GAME__;
    game.scene.getScene("MenuScene").scene.start("RulesScene");
  });

  await expect.poll(() => isActive(page, "RulesScene")).toBe(true);

  await testInfo.attach("rules-screen", {
    body: await page.screenshot(),
    contentType: "image/png",
  });

  expect(errors).toEqual([]);
});
