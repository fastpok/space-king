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
        Boolean((window as unknown as GameWindow).__PHASER_GAME__?.scene.isActive("MenuScene")),
      ),
    )
    .toBe(true);
}

// Drives the Phaser UI through its public scene manager. The game is a single
// canvas, so DOM locators are not available; these are the same calls the menu
// buttons make.
export async function enterGame(page: Page): Promise<void> {
  await openMenu(page);

  await page.evaluate(() => {
    const game = (window as unknown as GameWindow).__PHASER_GAME__;
    game.scene.getScene("MenuScene").scene.start("BootScene");
  });
  await expect
    .poll(() =>
      page.evaluate(() =>
        Boolean((window as unknown as GameWindow).__PHASER_GAME__?.scene.isActive("LobbyScene")),
      ),
    )
    .toBe(true);

  await page.evaluate(async () => {
    const lobby = (window as unknown as GameWindow).__PHASER_GAME__.scene.getScene("LobbyScene");
    await lobby.createRoom();
  });
  await expect
    .poll(() =>
      page.evaluate(() => {
        const lobby = (window as unknown as GameWindow).__PHASER_GAME__.scene.getScene("LobbyScene");
        return Boolean(lobby.room && lobby.room.state.players.size > 0);
      }),
    )
    .toBe(true);

  await page.evaluate(() => {
    const lobby = (window as unknown as GameWindow).__PHASER_GAME__.scene.getScene("LobbyScene");
    lobby.room.send("ready", { ready: true });
    lobby.room.send("startGame");
  });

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
