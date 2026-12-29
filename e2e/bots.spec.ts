import { expect, type Page, test } from "@playwright/test";
import { collectConsoleErrors, type GameWindow, openMenu, readLocalState } from "./helpers.js";

interface LobbyPlayer {
  id: string;
  team: string;
  role: string;
  isBot: boolean;
}

async function openLobbyRoom(page: Page): Promise<void> {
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
        const lobby = (window as unknown as GameWindow).__PHASER_GAME__.scene.getScene(
          "LobbyScene",
        );
        return Boolean(lobby.room && lobby.room.state.players.size > 0);
      }),
    )
    .toBe(true);
}

async function waitForPlayers(page: Page, count: number): Promise<void> {
  await expect
    .poll(() =>
      page.evaluate(() => {
        const lobby = (window as unknown as GameWindow).__PHASER_GAME__.scene.getScene(
          "LobbyScene",
        );
        return lobby.room ? lobby.room.state.players.size : -1;
      }),
    )
    .toBe(count);
}

async function lobbyPlayers(page: Page): Promise<LobbyPlayer[]> {
  return page.evaluate(() => {
    const lobby = (window as unknown as GameWindow).__PHASER_GAME__.scene.getScene("LobbyScene");
    const result: LobbyPlayer[] = [];
    lobby.room.state.players.forEach((player, id) => {
      result.push({
        id,
        team: player.team,
        role: player.role,
        isBot: player.isBot,
      });
    });
    return result;
  });
}

test("lobby bot controls create, fill, clear and remove only bots", async ({ page }, testInfo) => {
  const errors = collectConsoleErrors(page);
  await openLobbyRoom(page);
  await waitForPlayers(page, 1);

  // Left/blue panel: balanced ADD BOT picks King (host is a Soldier), then
  // targeted role buttons add Worker and Soldier to complete 1/1/2.
  await page.mouse.click(232, 444);
  await waitForPlayers(page, 2);
  await page.mouse.click(136, 490); // KING (rejected: blue already has one)
  await page.waitForTimeout(150);
  expect((await lobbyPlayers(page)).length).toBe(2);
  await page.mouse.click(232, 490); // WORKER
  await waitForPlayers(page, 3);
  await page.mouse.click(328, 490); // SOLDIER
  await waitForPlayers(page, 4);

  let players = await lobbyPlayers(page);
  const blue = players.filter((p) => p.team === "blue");
  expect(
    blue
      .filter((p) => p.isBot)
      .map((p) => p.role)
      .sort(),
  ).toEqual(["king", "soldier", "worker"]);

  // Right/gold panel: ADD BOT then per-team FILL.
  await page.mouse.click(1048, 444);
  await waitForPlayers(page, 5);
  await page.mouse.click(975, 534);
  await waitForPlayers(page, 8);
  players = await lobbyPlayers(page);
  const gold = players.filter((p) => p.team === "gold");
  expect(gold.every((p) => p.isBot)).toBe(true);
  expect(gold.map((p) => p.role).sort()).toEqual(["king", "soldier", "soldier", "worker"]);

  // Whole-lobby clear and fill.
  await page.mouse.click(740, 488);
  await waitForPlayers(page, 1);
  await page.mouse.click(540, 488);
  await waitForPlayers(page, 8);
  players = await lobbyPlayers(page);
  expect(players.filter((p) => p.isBot)).toHaveLength(7);
  expect(players.filter((p) => p.team === "blue")).toHaveLength(4);
  expect(players.filter((p) => p.team === "gold")).toHaveLength(4);

  await testInfo.attach("lobby-with-bots", {
    body: await page.screenshot(),
    contentType: "image/png",
  });

  // Roster row 0 is the human host on blue (no X button); row 1 is a bot.
  // Clicking row 0's right side must not remove a human, while row 1's X
  // removes that bot.
  await page.mouse.click(358, 288);
  await page.waitForTimeout(150);
  expect((await lobbyPlayers(page)).length).toBe(8);
  await page.mouse.click(358, 322);
  await waitForPlayers(page, 7);
  players = await lobbyPlayers(page);
  expect(players.filter((p) => p.team === "blue" && p.isBot)).toHaveLength(2);
  expect(players.filter((p) => p.team === "blue" && !p.isBot)).toHaveLength(1);

  expect(errors).toEqual([]);
});

test("a guest human joins a bot-filled room and both play with bots", async ({ page, context }) => {
  const errors = collectConsoleErrors(page);
  await openLobbyRoom(page);
  await waitForPlayers(page, 1);
  await page.mouse.click(540, 488); // FILL LOBBY -> host + 7 bots = 8
  await waitForPlayers(page, 8);

  const roomId = await page.evaluate(
    () =>
      (window as unknown as GameWindow).__PHASER_GAME__.scene.getScene("LobbyScene").room.roomId,
  );

  const guest = await context.newPage();
  const guestErrors = collectConsoleErrors(guest);
  await openMenu(guest);
  await guest.route("**/rooms", async (route) => {
    const response = await route.fetch();
    const rooms = await response.json();
    await route.fulfill({
      json: rooms.filter((room: { roomId: string }) => room.roomId === roomId),
    });
  });
  await guest.keyboard.press("Enter");
  await guest.waitForFunction(() => {
    const scene = (window as unknown as GameWindow).__PHASER_GAME__.scene.getScene("LobbyScene");
    return scene?.children?.list.some((item: { items?: unknown[] }) => item.items?.length);
  });
  // Room browser must offer JOIN even though the room already has 8 players:
  // only one is human, and the server evicts a bot on join.
  await guest.mouse.click(764, 236);
  await waitForPlayers(guest, 8);

  const hostPlayers = await lobbyPlayers(page);
  expect(hostPlayers).toHaveLength(8);
  expect(hostPlayers.filter((p) => p.isBot)).toHaveLength(6);
  expect(hostPlayers.filter((p) => !p.isBot)).toHaveLength(2);
  await expect.poll(async () => (await lobbyPlayers(guest)).filter((p) => p.isBot).length).toBe(6);

  // Start a human + bot match; both clients render all 8 actors and bots move.
  await page.mouse.click(536, 536); // READY
  await page.waitForFunction(() => {
    const { room } = (window as unknown as GameWindow).__PHASER_GAME__.scene.getScene("LobbyScene");
    return room.state.players.get(room.sessionId)?.ready;
  });
  await page.mouse.click(726, 536); // START GAME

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
  await expect
    .poll(() =>
      guest.evaluate(() =>
        Boolean((window as unknown as GameWindow).__PHASER_GAME__?.scene.isActive("GameScene")),
      ),
    )
    .toBe(true);
  await expect.poll(async () => (await readLocalState(page)).displays).toBe(8);
  await expect.poll(async () => (await readLocalState(guest)).displays).toBe(8);

  const botPositions = () =>
    page.evaluate(() => {
      const scene = (window as unknown as GameWindow).__PHASER_GAME__.scene.getScene("GameScene");
      const result: Record<string, { x: number; y: number }> = {};
      scene.room.state.players.forEach((player, id) => {
        if (player.isBot) result[id] = { x: player.x, y: player.y };
      });
      return result;
    });
  const startPositions = await botPositions();
  await expect
    .poll(async () => {
      const positions = await botPositions();
      return Object.entries(positions).some(([id, pos]) => {
        const start = startPositions[id];
        return !start || Math.hypot(pos.x - start.x, pos.y - start.y) > 30;
      });
    })
    .toBe(true);

  expect(errors).toEqual([]);
  expect(guestErrors).toEqual([]);
});
