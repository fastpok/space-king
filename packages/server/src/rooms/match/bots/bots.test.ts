import {
  COUNTDOWN_DURATION,
  getTeamSpawn,
  ROLE_CONFIG,
  TEAM_FILL_TARGET,
} from "@space-king/shared";
import { describe, expect, it } from "vitest";
import { MatchEngine, type NextInput } from "../MatchEngine.js";
import { GAMEOVER_DURATION_MS } from "../phase.js";

const FRAME_MS = 1000 / 60;
const NO_INPUT: NextInput = () => null;

function advance(engine: MatchEngine, ms: number, nextInput: NextInput = NO_INPUT) {
  let remaining = ms;
  while (remaining > 0) {
    const dt = Math.min(FRAME_MS, remaining);
    engine.step(dt, nextInput);
    remaining -= dt;
  }
}

function startPlaying(engine: MatchEngine) {
  engine.command([...engine.state.players.keys()][0] ?? "nobody", { type: "startGame" });
  advance(engine, COUNTDOWN_DURATION * 1000 + FRAME_MS);
  expect(engine.state.phase).toBe("playing");
}

function teamBots(engine: MatchEngine, team: "blue" | "gold") {
  const bots: Array<{ id: string; role: string }> = [];
  engine.state.players.forEach((player, id) => {
    if (player.team === team && player.isBot) bots.push({ id, role: player.role });
  });
  return bots;
}

function roleCounts(roles: string[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const role of roles) counts[role] = (counts[role] ?? 0) + 1;
  return counts;
}

describe("bot lifecycle and lobby commands", () => {
  it("fills teams to King + Worker + Soldier + Soldier and respects all limits", () => {
    const engine = new MatchEngine();
    engine.addPlayer("host");

    engine.command("host", { type: "addBot", team: "blue" });
    engine.command("host", { type: "addBot", team: "blue" });
    engine.command("host", { type: "addBot", team: "blue" });
    expect(engine.state.players.size).toBe(4);
    expect(roleCounts(teamBots(engine, "blue").map((bot) => bot.role))).toEqual({
      king: 1,
      worker: 1,
      soldier: 1,
    });

    // Blue is at its fill target: another add is ignored.
    engine.command("host", { type: "addBot", team: "blue" });
    expect(engine.state.players.size).toBe(4);

    engine.command("host", { type: "fillBots", team: "gold" });
    const gold = teamBots(engine, "gold");
    expect(gold).toHaveLength(TEAM_FILL_TARGET);
    expect(roleCounts(gold.map((bot) => bot.role))).toEqual({
      king: 1,
      worker: 1,
      soldier: 2,
    });
    expect(engine.state.players.size).toBe(8);

    // Room is at total capacity: no ninth player of any kind.
    engine.command("host", { type: "addBot", team: "gold" });
    engine.command("host", { type: "fillBots", team: "all" });
    expect(engine.state.players.size).toBe(8);

    // removeBot only ever targets bots, never humans.
    engine.command("host", { type: "removeBot", botId: "host" });
    expect(engine.state.players.has("host")).toBe(true);
    engine.command("host", { type: "removeBot", botId: gold[0].id });
    expect(engine.state.players.has(gold[0].id)).toBe(false);
    expect(engine.state.players.size).toBe(7);

    // Team clear leaves the other team and all humans untouched.
    engine.command("host", { type: "clearBots", team: "blue" });
    expect(teamBots(engine, "blue")).toHaveLength(0);
    expect(teamBots(engine, "gold")).toHaveLength(3);
    expect(engine.state.players.has("host")).toBe(true);

    // Whole-lobby fill tops every team back up to 4 (total limit 8).
    engine.command("host", { type: "fillBots", team: "all" });
    expect(teamBots(engine, "blue")).toHaveLength(3);
    expect(teamBots(engine, "gold")).toHaveLength(4);
    expect(engine.state.players.size).toBe(8);

    engine.command("host", { type: "clearBots", team: "all" });
    expect(engine.state.players.size).toBe(1);
  });

  it("enforces one King per team for humans and bots, including manual role adds", () => {
    const engine = new MatchEngine();
    engine.addPlayer("host");

    engine.command("host", { type: "addBot", team: "blue", role: "king" });
    expect(teamBots(engine, "blue")).toHaveLength(1);
    const botKingId = teamBots(engine, "blue")[0].id;

    // A second bot King is rejected while the first is still on the team.
    engine.command("host", { type: "addBot", team: "blue", role: "king" });
    expect(teamBots(engine, "blue")).toHaveLength(1);

    // Removing the bot King hands the unique slot back to the human.
    engine.command("host", { type: "removeBot", botId: botKingId });
    engine.command("host", { type: "selectRole", role: "king" });
    expect(engine.state.players.get("host")!.role).toBe("king");
    engine.command("host", { type: "addBot", team: "blue", role: "king" });
    expect(teamBots(engine, "blue")).toHaveLength(0);
    expect(engine.state.players.size).toBe(1);

    engine.command("host", { type: "addBot", team: "blue", role: "warrior" as never });
    expect(engine.state.players.size).toBe(1);
    engine.command("host", { type: "addBot", team: "purple" as never });
    expect(engine.state.players.size).toBe(1);

    // Auto-fill respects the role already occupied by the human King.
    engine.command("host", { type: "fillBots", team: "blue" });
    expect(roleCounts(teamBots(engine, "blue").map((bot) => bot.role))).toEqual({
      worker: 1,
      soldier: 2,
    });
  });

  it("ignores bot commands outside the lobby and invalid selections", () => {
    const engine = new MatchEngine();
    engine.addPlayer("host");
    engine.command("host", { type: "fillBots", team: "all" });
    const botId = [...engine.state.players.values()].find((player) => player.isBot)!.id;
    engine.command("host", { type: "fillBots", team: "purple" as never });
    engine.command("host", { type: "clearBots", team: "purple" as never });
    expect(engine.state.players.size).toBe(8);

    startPlaying(engine);
    engine.command("host", { type: "clearBots", team: "all" });
    engine.command("host", { type: "removeBot", botId });
    engine.command("host", { type: "addBot", team: "blue" });
    expect(engine.state.players.size).toBe(8);
    expect(engine.state.players.has(botId)).toBe(true);

    // Bots themselves cannot issue lobby commands.
    engine.command(botId, { type: "addBot", team: "blue" });
    expect(engine.state.players.size).toBe(8);
  });

  it("evicts a non-King bot when a human joins a full human+bot room", () => {
    const engine = new MatchEngine();
    engine.addPlayer("host");
    engine.command("host", { type: "selectRole", role: "soldier" });
    engine.command("host", { type: "addBot", team: "blue", role: "king" });
    engine.command("host", { type: "addBot", team: "blue", role: "worker" });
    engine.command("host", { type: "addBot", team: "blue", role: "soldier" });
    engine.command("host", { type: "fillBots", team: "gold" });
    expect(engine.state.players.size).toBe(8);

    const kingsBefore = [...engine.state.players.values()].filter(
      (player) => player.isBot && player.role === "king",
    ).length;
    const botsBefore = [...engine.state.players.values()].filter((player) => player.isBot).length;

    engine.addPlayer("guest");
    expect(engine.state.players.has("guest")).toBe(true);
    expect(engine.state.players.get("guest")!.team).toBe("blue");
    expect(engine.state.players.size).toBe(8);
    const botsAfter = [...engine.state.players.values()].filter((player) => player.isBot).length;
    expect(botsAfter).toBe(botsBefore - 1);
    const kingsAfter = [...engine.state.players.values()].filter(
      (player) => player.isBot && player.role === "king",
    ).length;
    expect(kingsAfter).toBe(kingsBefore);
  });

  it("promotes a human to King when a King bot is evicted in the lobby", () => {
    const engine = new MatchEngine();
    for (const id of ["a", "b", "c", "d", "e", "f"]) engine.addPlayer(id);
    engine.command("a", { type: "addBot", team: "blue", role: "king" });
    engine.command("a", { type: "addBot", team: "gold", role: "king" });
    expect(engine.state.players.size).toBe(8);

    engine.addPlayer("guest");
    expect(engine.state.players.size).toBe(8);
    expect(engine.state.players.has("guest")).toBe(true);
    for (const team of ["blue", "gold"] as const) {
      const hasKing = [...engine.state.players.values()].some(
        (player) => player.team === team && player.role === "king",
      );
      expect(hasKing, `${team} kept a King`).toBe(true);
    }
    const humanKings = [...engine.state.players.values()].filter(
      (player) => !player.isBot && player.role === "king",
    );
    expect(humanKings).toHaveLength(1);
  });

  it("rejects a live join when evicting a King bot would leave the team without a human King", () => {
    const engine = new MatchEngine();
    for (const id of ["a", "b", "c", "d", "e", "f"]) engine.addPlayer(id);
    engine.command("a", { type: "addBot", team: "blue", role: "king" });
    engine.addPlayer("g");
    expect(engine.state.players.size).toBe(8);
    startPlaying(engine);

    // Empty the bot King's team and fill it with unconfirmed late joiners so
    // they cannot replace the King yet.
    for (const id of ["a", "c", "e"]) engine.removePlayer(id);
    for (const id of ["p1", "p2", "p3"]) engine.addPlayer(id);
    expect(engine.state.players.size).toBe(8);
    expect(engine.state.players.get("p1")!.pending).toBe(true);
    const kingBotId = [...engine.state.players.entries()].find(
      ([, player]) => player.isBot && player.role === "king",
    )![0];

    expect(() => engine.addPlayer("late")).toThrow();
    expect(engine.state.players.size).toBe(8);
    expect(engine.state.players.get(kingBotId)?.role).toBe("king");
    expect(engine.state.blueScore).toBe(0);
    expect(engine.state.goldScore).toBe(0);
  });

  it("evicting a King bot to make room for a human does not award a King kill", () => {
    const engine = new MatchEngine();
    for (const id of ["a", "b", "c", "d", "e", "f"]) engine.addPlayer(id);
    engine.command("a", { type: "addBot", team: "blue", role: "king" });
    engine.command("a", { type: "addBot", team: "gold", role: "king" });
    expect(engine.state.players.size).toBe(8);
    startPlaying(engine);

    engine.addPlayer("late");
    expect(engine.state.phase).toBe("playing");
    expect(engine.state.players.size).toBe(8);
    expect(engine.state.players.get("late")!.pending).toBe(true);
    expect(engine.state.blueScore).toBe(0);
    expect(engine.state.goldScore).toBe(0);
    for (const team of ["blue", "gold"] as const) {
      const hasKing = [...engine.state.players.values()].some(
        (player) => player.team === team && player.role === "king",
      );
      expect(hasKing, `${team} kept a King`).toBe(true);
    }
    const humanKings = [...engine.state.players.values()].filter(
      (player) => !player.isBot && player.role === "king",
    );
    expect(humanKings).toHaveLength(1);
  });
});

describe("bot matches", () => {
  it("worker and King bots deliver resources for an economic win, then persist and reset", () => {
    const engine = new MatchEngine();
    engine.addPlayer("host");
    engine.command("host", { type: "selectTeam", team: "gold" });
    engine.command("host", { type: "fillBots", team: "blue" });
    const blueBotsBefore = teamBots(engine, "blue");
    expect(blueBotsBefore).toHaveLength(4);

    startPlaying(engine);
    let ticks = 0;
    while (engine.state.phase === "playing" && ticks < 60 * 120) {
      engine.step(FRAME_MS, NO_INPUT);
      ticks++;
    }

    expect(engine.state.phase).toBe("gameover");
    expect(engine.state.winner).toBe("blue");
    expect(engine.state.winCondition).toBe("economic");
    expect(engine.state.blueResources).toBeGreaterThanOrEqual(3);
    expect(engine.state.goldResources).toBe(0);

    advance(engine, GAMEOVER_DURATION_MS + FRAME_MS);
    expect(engine.state.phase).toBe("lobby");
    for (const bot of blueBotsBefore) {
      const player = engine.state.players.get(bot.id)!;
      expect(player.isBot).toBe(true);
      expect(player.role).toBe(bot.role);
      expect(player.alive).toBe(true);
      const role = bot.role as "king" | "worker" | "soldier";
      const spawn = getTeamSpawn("blue", ROLE_CONFIG[role].hitboxW);
      expect(player.hp).toBe(ROLE_CONFIG[role].hp);
      expect(player.x).toBe(spawn.x);
      expect(player.y).toBe(spawn.y);
    }
    engine.state.resources.forEach((resource) => {
      expect(resource.active).toBe(true);
      expect(resource.carriedBy).toBe("");
    });
  });

  it("soldier bots kill and respawn the enemy King for a military win", () => {
    const engine = new MatchEngine();
    engine.addPlayer("host"); // idle blue human soldier
    engine.command("host", { type: "addBot", team: "blue", role: "king" });
    engine.command("host", { type: "addBot", team: "blue", role: "worker" });
    engine.command("host", { type: "addBot", team: "blue", role: "soldier" });
    engine.command("host", { type: "addBot", team: "gold", role: "king" });
    for (let i = 0; i < 3; i++) {
      engine.command("host", { type: "addBot", team: "gold", role: "worker" });
    }
    const goldKingId = [...engine.state.players.entries()].find(
      ([, player]) => player.team === "gold" && player.role === "king",
    )![0];
    const goldKing = engine.state.players.get(goldKingId)!;
    const goldSpawn = getTeamSpawn("gold", ROLE_CONFIG.king.hitboxW);

    startPlaying(engine);
    let sawDead = false;
    let sawRespawnAtSpawn = false;
    let ticks = 0;
    while (engine.state.phase === "playing" && ticks < 60 * 120) {
      engine.step(FRAME_MS, NO_INPUT);
      ticks++;
      if (goldKing.hp <= 0 || !goldKing.alive) {
        sawDead = true;
      } else if (sawDead && goldKing.respawnTimer <= 0) {
        const atSpawn =
          Math.abs(goldKing.x - goldSpawn.x) < 1 && Math.abs(goldKing.y - goldSpawn.y) < 1;
        if (atSpawn) sawRespawnAtSpawn = true;
      }
    }

    expect(engine.state.phase).toBe("gameover");
    expect(engine.state.winner).toBe("blue");
    expect(engine.state.winCondition).toBe("military");
    expect(engine.state.blueScore).toBeGreaterThanOrEqual(3);
    expect(sawDead).toBe(true);
    expect(sawRespawnAtSpawn).toBe(true);
  });

  it("keeps all bot roles moving during a balanced bot match", () => {
    const engine = new MatchEngine();
    engine.addPlayer("host"); // blue idle human; both teams still bot-filled
    engine.command("host", { type: "fillBots", team: "all" });
    expect(engine.state.players.size).toBe(8);
    startPlaying(engine);

    const botIds = [...engine.state.players.entries()]
      .filter(([, player]) => player.isBot)
      .map(([id]) => id);

    // Let everyone settle from spawn first, then track movement away from that
    // settled anchor over the next 20 seconds.
    advance(engine, 2000);
    const anchors = new Map<string, { x: number; y: number }>();
    const maxDistance = new Map<string, number>(botIds.map((id) => [id, 0]));
    let ticks = 0;
    while (engine.state.phase === "playing" && ticks < 60 * 20) {
      engine.step(FRAME_MS, NO_INPUT);
      ticks++;
      for (const id of botIds) {
        const player = engine.state.players.get(id);
        if (!player?.alive) continue;
        let anchor = anchors.get(id);
        if (!anchor) {
          anchor = { x: player.x, y: player.y };
          anchors.set(id, anchor);
        }
        const moved = Math.hypot(player.x - anchor.x, player.y - anchor.y);
        if (moved > (maxDistance.get(id) ?? 0)) maxDistance.set(id, moved);
      }
    }

    for (const id of botIds) {
      expect(maxDistance.get(id) ?? 0, `${id} stayed near its settle point`).toBeGreaterThan(40);
    }
  });
});
