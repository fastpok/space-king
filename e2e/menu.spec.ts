import { expect, test } from "@playwright/test";
import { collectConsoleErrors, type GameWindow, openMenu } from "./helpers.js";

function isActive(page: import("@playwright/test").Page, key: string): Promise<boolean> {
  return page.evaluate(
    (sceneKey) =>
      Boolean((window as unknown as GameWindow).__PHASER_GAME__?.scene.isActive(sceneKey)),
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
    return (
      ["ui-poster", "ui-logo"].every((key) =>
        items.some((item: { texture?: { key: string } }) => item.texture?.key === key),
      ) &&
      ["PLAY", "RULES", "SETTINGS"].every((name) =>
        items.some((item: { name: string }) => item.name === name),
      )
    );
  });
  await testInfo.attach("title-screen", {
    body: await page.screenshot(),
    contentType: "image/png",
  });

  await page.mouse.move(760, 472);
  await page.keyboard.press("ArrowUp");
  await page.mouse.move(100, 100);
  await page.keyboard.press("Enter");

  await expect.poll(() => isActive(page, "RulesScene")).toBe(true);

  await testInfo.attach("rules-screen", {
    body: await page.screenshot(),
    contentType: "image/png",
  });

  await page.mouse.click(156, 656);
  await expect.poll(() => isActive(page, "MenuScene")).toBe(true);
  // Phaser registers interactive zones at the next scene update.
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const menu = (window as unknown as GameWindow).__PHASER_GAME__.scene.getScene("MenuScene");
        menu.events.once("postupdate", () => resolve());
      }),
  );
  await page.mouse.click(760, 472);
  await expect.poll(() => isActive(page, "SettingsScene")).toBe(true);
  await expect.poll(() => isActive(page, "LobbyScene")).toBe(false);
  await page.mouse.click(1120, 216);
  await expect
    .poll(() =>
      page.evaluate(() =>
        (window as unknown as GameWindow).__PHASER_GAME__.scene.isActive("FpsScene"),
      ),
    )
    .toBe(true);
  await page.mouse.click(1120, 216);
  await page.keyboard.press("Escape");
  await expect.poll(() => isActive(page, "MenuScene")).toBe(true);
  expect(errors).toEqual([]);
});
