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

  await page.waitForFunction(() => {
    const game = (window as unknown as GameWindow).__PHASER_GAME__;
    const items = game.scene.getScene("MenuScene").children.list;
    return items.filter((item: { texture?: { key: string } }) => item.texture?.key.endsWith("-idle")).length === 6;
  });
  await testInfo.attach("shipyard-menu", {
    body: await page.screenshot(),
    contentType: "image/png",
  });

  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");

  await expect.poll(() => isActive(page, "RulesScene")).toBe(true);

  await testInfo.attach("rules-screen", {
    body: await page.screenshot(),
    contentType: "image/png",
  });

  await page.mouse.click(640, 646);
  await expect.poll(() => isActive(page, "MenuScene")).toBe(true);
  await page.mouse.click(640, 482);
  await expect.poll(() => isActive(page, "SettingsScene")).toBe(true);
  await expect.poll(() => isActive(page, "LobbyScene")).toBe(false);
  expect(errors).toEqual([]);
});
