import { expect, type Page } from "@playwright/test";

export interface GameWindow extends Window {
  __PHASER_GAME__: {
    scene: {
      isActive: (key: string) => boolean;
      getScene: (key: string) => any;
    };
  };
}

export interface LocalGameState {
  phase: string;
  predicting: boolean;
  hasWorld: boolean;
  tickRate?: number;
  predictedX?: number;
  serverX?: number;
  serverVx?: number;
  attackSeq: number;
  ack?: number;
  sent?: number;
  displays: number;
}

export function collectConsoleErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(`PAGEERROR ${error.message}`));
  return errors;
}

export async function openMenu(page: Page): Promise<void> {
  await page.goto("/");
  await expect
    .poll(() =>
      page.evaluate(() =>
        Boolean((window as unknown as GameWindow).__PHASER_GAME__?.scene.getScene("MenuScene")?.children?.getByName("PLAY")),
      ),
    )
    .toBe(true);
}

// Use real canvas clicks so layout and interaction regressions fail the match test.
export async function enterGame(page: Page): Promise<void> {
  await openMenu(page);

  await page.keyboard.press("Enter");
  await expect
    .poll(() =>
      page.evaluate(() =>
        Boolean((window as unknown as GameWindow).__PHASER_GAME__?.scene.isActive("LobbyScene")),
      ),
    )
    .toBe(true);

  await page.mouse.click(1040, 528);
  await expect
    .poll(() =>
      page.evaluate(() => {
        const lobby = (window as unknown as GameWindow).__PHASER_GAME__.scene.getScene("LobbyScene");
        return Boolean(lobby.room && lobby.room.state.players.size > 0);
      }),
    )
    .toBe(true);

  await page.mouse.click(536, 536);
  await page.waitForFunction(() => {
    const { room } = (window as unknown as GameWindow).__PHASER_GAME__.scene.getScene("LobbyScene");
    return room.state.players.get(room.sessionId)?.ready;
  });
  await page.mouse.click(726, 536);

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

export async function readLocalState(page: Page): Promise<LocalGameState> {
  return page.evaluate(() => {
    const scene = (window as unknown as GameWindow).__PHASER_GAME__.scene.getScene("GameScene");
    const local = scene.room.state.players.get(scene.room.sessionId);
    return {
      phase: scene.room.state.phase,
      predicting: scene.predicting,
      hasWorld: Boolean(scene.world),
      tickRate: scene.inputHandle?.tickRate,
      predictedX: scene.world?.body.x,
      serverX: local?.x,
      serverVx: local?.vx,
      attackSeq: local?.attackSeq ?? 0,
      ack: scene.inputHandle?.lastProcessed,
      sent: scene.inputHandle?.sentCount,
      displays: scene.playerDisplays.size,
    };
  });
}
