import { expect, type Page, test } from "@playwright/test";
import { collectConsoleErrors, type GameWindow, readLocalState } from "./helpers.js";

test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });

interface TouchPoint {
  id: number;
  x: number;
  y: number;
}

async function worldPoint(page: Page, wx: number, wy: number): Promise<{ x: number; y: number }> {
  return page.evaluate(
    ([x, y]) => {
      const canvas = document.querySelector("canvas")!;
      const rect = canvas.getBoundingClientRect();
      return {
        x: rect.left + (x / 1280) * rect.width,
        y: rect.top + (y / 720) * rect.height,
      };
    },
    [wx, wy],
  );
}

async function tapWorld(page: Page, wx: number, wy: number): Promise<void> {
  const point = await worldPoint(page, wx, wy);
  await page.touchscreen.tap(point.x, point.y);
}

async function nextPostUpdate(page: Page, sceneKey: string): Promise<void> {
  await page.evaluate(
    (key) =>
      new Promise<void>((resolve) => {
        const scene = (window as unknown as GameWindow).__PHASER_GAME__.scene.getScene(key);
        scene.events.once("postupdate", () => resolve());
      }),
    sceneKey,
  );
}

async function dispatchTouch(
  page: Page,
  type: "touchstart" | "touchmove" | "touchend" | "touchcancel",
  active: TouchPoint[],
  changed: TouchPoint[],
): Promise<void> {
  await page.evaluate(
    ({ type, active, changed }) => {
      const canvas = document.querySelector("canvas")!;
      const make = (p: TouchPoint) =>
        new Touch({
          identifier: p.id,
          target: canvas,
          clientX: p.x,
          clientY: p.y,
          screenX: p.x,
          screenY: p.y,
          pageX: p.x,
          pageY: p.y,
          radiusX: 4,
          radiusY: 4,
          force: 1,
        });
      const touches = active.map(make);
      canvas.dispatchEvent(
        new TouchEvent(type, {
          touches,
          targetTouches: touches,
          changedTouches: changed.map(make),
          bubbles: true,
          cancelable: true,
        }),
      );
    },
    { type, active, changed },
  );
}

async function enterGameByTouch(page: Page): Promise<void> {
  await page.goto("/");
  await expect
    .poll(() =>
      page.evaluate(() =>
        Boolean(
          (window as unknown as GameWindow).__PHASER_GAME__?.scene
            .getScene("MenuScene")
            ?.children?.getByName("PLAY"),
        ),
      ),
    )
    .toBe(true);
  await nextPostUpdate(page, "MenuScene");
  await tapWorld(page, 640, 378);

  await expect
    .poll(() =>
      page.evaluate(() =>
        Boolean((window as unknown as GameWindow).__PHASER_GAME__?.scene.isActive("LobbyScene")),
      ),
    )
    .toBe(true);
  await nextPostUpdate(page, "LobbyScene");
  await tapWorld(page, 1040, 528);
  await expect
    .poll(() =>
      page.evaluate(() => {
        const lobby = (window as unknown as GameWindow).__PHASER_GAME__.scene.getScene(
          "LobbyScene",
        );
        return Boolean(lobby?.room && lobby.room.state.players.size > 0);
      }),
    )
    .toBe(true);
  await nextPostUpdate(page, "LobbyScene");
  await tapWorld(page, 726, 522);

  await expect
    .poll(
      () =>
        page.evaluate(() =>
          Boolean((window as unknown as GameWindow).__PHASER_GAME__?.scene.isActive("GameScene")),
        ),
      { timeout: 15_000 },
    )
    .toBe(true);
  await expect
    .poll(
      () =>
        page.evaluate(
          () =>
            (window as unknown as GameWindow).__PHASER_GAME__.scene.getScene("GameScene").room.state
              .phase,
        ),
      { timeout: 15_000 },
    )
    .toBe("playing");
}

test("asks for landscape on a phone in portrait", async ({ page }) => {
  await page.goto("/");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator("#rotate-overlay")).toBeVisible();
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(page.locator("#rotate-overlay")).toBeHidden();
});

test("plays with on-screen touch controls and multi-touch", async ({ page }) => {
  const errors = collectConsoleErrors(page);
  await enterGameByTouch(page);

  await expect
    .poll(() =>
      page.evaluate(() => {
        const scene = (window as unknown as GameWindow).__PHASER_GAME__.scene.getScene("GameScene");
        return (
          Boolean(scene.touchControls) &&
          scene.children.getByName("touch-controls")?.visible === true
        );
      }),
    )
    .toBe(true);

  // Hold RIGHT with one finger and verify the predicted player moves.
  const start = await readLocalState(page);
  const startX = start.serverX ?? 0;
  const right = await worldPoint(page, 264, 612);
  await dispatchTouch(page, "touchstart", [{ id: 1, ...right }], [{ id: 1, ...right }]);
  await page.waitForTimeout(700);
  await dispatchTouch(page, "touchend", [], [{ id: 1, ...right }]);
  await expect
    .poll(async () => (await readLocalState(page)).serverX ?? 0)
    .toBeGreaterThan(startX + 20);

  // Hold JUMP to take off, then tap DIVE with a second finger. The tap
  // starts and ends before the next fixed tick, so this also checks the latch.
  const jump = await worldPoint(page, 1160, 600);
  const dive = await worldPoint(page, 1000, 636);
  const beforeAttack = await readLocalState(page);
  await dispatchTouch(page, "touchstart", [{ id: 1, ...jump }], [{ id: 1, ...jump }]);
  await page.waitForTimeout(350);
  await dispatchTouch(
    page,
    "touchstart",
    [
      { id: 1, ...jump },
      { id: 2, ...dive },
    ],
    [{ id: 2, ...dive }],
  );
  await dispatchTouch(page, "touchend", [{ id: 1, ...jump }], [{ id: 2, ...dive }]);
  await expect
    .poll(async () => (await readLocalState(page)).attackSeq)
    .toBeGreaterThan(beforeAttack.attackSeq);
  await dispatchTouch(page, "touchend", [], [{ id: 1, ...jump }]);

  expect(errors).toEqual([]);
});
