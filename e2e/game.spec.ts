import { expect, test } from "@playwright/test";
import { collectConsoleErrors, enterGame, readLocalState } from "./helpers.js";

test("creates a room, predicts movement and reconciles with the server", async ({ page }, testInfo) => {
  const errors = collectConsoleErrors(page);
  await enterGame(page);

  const start = await readLocalState(page);
  expect(start.phase).toBe("playing");
  expect(start.predicting).toBe(true);
  expect(start.hasWorld).toBe(true);
  expect(start.tickRate).toBe(60);
  expect(start.displays).toBeGreaterThanOrEqual(1);

  const startX = start.serverX ?? 0;

  await page.keyboard.down("d");
  await page.waitForTimeout(700);
  await page.keyboard.up("d");

  await expect
    .poll(async () => (await readLocalState(page)).serverX ?? 0)
    .toBeGreaterThan(startX + 20);

  // Let the final ack land after the key release.
  await page.waitForTimeout(250);
  const moved = await readLocalState(page);
  expect(moved.predicting).toBe(true);
  expect(moved.predictedX).toBeDefined();
  expect(moved.serverX).toBeDefined();
  expect(Math.abs((moved.predictedX ?? 0) - (moved.serverX ?? 0))).toBeLessThan(2);

  // One dash per press: the server increments attackSeq when the dash starts.
  // Attacks are downward dashes, so start from the air rather than the floor.
  await page.keyboard.down("w");
  await page.waitForTimeout(350);
  await page.keyboard.up("w");
  await page.waitForTimeout(100);

  const attackBefore = moved.attackSeq;
  await page.keyboard.down("j");
  await page.waitForTimeout(120);
  await page.keyboard.up("j");
  await expect
    .poll(async () => (await readLocalState(page)).attackSeq)
    .toBeGreaterThan(attackBefore);

  await testInfo.attach("game-after-move", {
    body: await page.screenshot(),
    contentType: "image/png",
  });

  expect(errors).toEqual([]);
});
