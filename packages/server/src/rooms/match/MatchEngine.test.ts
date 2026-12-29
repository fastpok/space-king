import {
  COUNTDOWN_DURATION,
  KING_KILLS_TO_WIN,
  type PhysicsInput,
  RESOURCE_WIN_SCORE,
  TEAM_BASES,
} from "@space-king/shared";
import { describe, expect, it } from "vitest";
import { MatchEngine, type NextInput } from "./MatchEngine.js";
import { GAMEOVER_DURATION_MS } from "./phase.js";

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

describe("MatchEngine", () => {
  it("balances teams on join and cleans up on leave", () => {
    const engine = new MatchEngine();
    engine.addPlayer("a");
    engine.addPlayer("b");
    engine.addPlayer("c");
    engine.addPlayer("d");

    expect(engine.state.players.get("a")!.team).toBe("blue");
    expect(engine.state.players.get("b")!.team).toBe("gold");
    expect(engine.state.players.get("c")!.team).toBe("blue");
    expect(engine.state.players.get("d")!.team).toBe("gold");
    expect(engine.snapshot()).toEqual({ phase: "lobby", playerCount: 4 });

    engine.removePlayer("b");
    expect(engine.state.players.has("b")).toBe(false);
    expect(engine.snapshot()).toEqual({ phase: "lobby", playerCount: 3 });

    engine.addPlayer("e");
    expect(engine.state.players.get("e")!.team).toBe("gold");
  });

  it("only accepts ready in the lobby and starts a countdown", () => {
    const engine = new MatchEngine();
    engine.addPlayer("a");
    engine.command("unknown", { type: "startGame" });
    expect(engine.state.phase).toBe("lobby");

    engine.command("a", { type: "ready", ready: true });
    expect(engine.state.players.get("a")!.ready).toBe(true);

    engine.command("a", { type: "startGame" });
    expect(engine.state.phase).toBe("countdown");
    expect(engine.state.countdown).toBe(COUNTDOWN_DURATION);

    engine.command("a", { type: "ready", ready: false });
    expect(engine.state.players.get("a")!.ready).toBe(true);

    advance(engine, COUNTDOWN_DURATION * 1000 - 1);
    expect(engine.state.phase).toBe("countdown");
    advance(engine, 1 + FRAME_MS);
    expect(engine.state.phase).toBe("playing");
    expect(engine.state.countdown).toBe(0);
    expect(engine.state.players.get("a")!.alive).toBe(true);
  });

  it("enforces one king per team and demotes a king who switches into one", () => {
    const engine = new MatchEngine();
    engine.addPlayer("a"); // blue
    engine.addPlayer("b"); // gold
    engine.addPlayer("c"); // blue

    engine.command("a", { type: "selectRole", role: "king" });
    expect(engine.state.players.get("a")!.role).toBe("king");

    engine.command("c", { type: "selectRole", role: "king" });
    expect(engine.state.players.get("c")!.role).toBe("soldier");

    engine.command("c", { type: "selectTeam", team: "gold" });
    expect(engine.state.players.get("c")!.team).toBe("gold");
    engine.command("c", { type: "selectRole", role: "king" });
    expect(engine.state.players.get("c")!.role).toBe("king");

    // Switching into blue, which already has a king, demotes the switcher.
    engine.command("c", { type: "selectTeam", team: "blue" });
    expect(engine.state.players.get("c")!.team).toBe("blue");
    expect(engine.state.players.get("c")!.role).toBe("soldier");
  });

  it("keeps a late joiner pending until confirmJoin, then spawns them", () => {
    const engine = new MatchEngine();
    engine.addPlayer("a");
    startPlaying(engine);

    engine.addPlayer("late");
    const late = engine.state.players.get("late")!;
    expect(late.pending).toBe(true);
    expect(late.alive).toBe(false);

    engine.command("late", { type: "selectRole", role: "worker" });
    engine.command("late", { type: "confirmJoin" });
    const confirmed = engine.state.players.get("late")!;
    expect(confirmed.pending).toBe(false);
    expect(confirmed.alive).toBe(true);
    expect(confirmed.role).toBe("worker");

    engine.command("late", { type: "selectRole", role: "king" });
    expect(engine.state.players.get("late")!.role).toBe("worker");
  });

  it("picks up a resource with a worker and delivers it at the base", () => {
    const engine = new MatchEngine();
    engine.addPlayer("a");
    engine.command("a", { type: "selectRole", role: "worker" });
    startPlaying(engine);

    const carryingResource = () => {
      let found: { id: string; active: boolean; carriedBy: string } | undefined;
      engine.state.resources.forEach((resource, id) => {
        if (resource.carriedBy === "a")
          found = { id, active: resource.active, carriedBy: resource.carriedBy };
      });
      return found;
    };

    const holdingRight: NextInput = () => ({
      left: false,
      right: true,
      jump: false,
      attack: false,
    });
    for (let i = 0; i < 600 && !engine.state.players.get("a")!.carrying; i++) {
      engine.step(FRAME_MS, holdingRight);
    }
    const carried = carryingResource();
    expect(carried).toBeDefined();
    expect(engine.state.players.get("a")!.carrying).toBe(true);

    const holdingLeft: NextInput = () => ({ left: true, right: false, jump: false, attack: false });
    for (let i = 0; i < 600 && engine.state.blueResources === 0; i++) {
      engine.step(FRAME_MS, holdingLeft);
    }
    expect(engine.state.blueResources).toBe(1);
    const delivered = engine.state.resources.get(carried!.id)!;
    expect(delivered.active).toBe(false);
    expect(delivered.carriedBy).toBe("");
    expect(engine.state.players.get("a")!.carrying).toBe(false);
  });

  it("scores a King kill and ends the match at the military threshold", () => {
    const engine = new MatchEngine();
    engine.addPlayer("blue"); // blue soldier attacker
    engine.addPlayer("gold"); // gold king target
    engine.command("gold", { type: "selectRole", role: "king" });
    startPlaying(engine);

    const blue = engine.state.players.get("blue")!;
    const king = engine.state.players.get("gold")!;
    expect(king.role).toBe("king");
    expect(blue.team).toBe("blue");

    // Fly the soldier next to the King and dive at it until the King dies.
    let ticks = 0;
    while (engine.state.phase === "playing" && ticks < 6000 && king.hp > 0) {
      engine.step(FRAME_MS, (sessionId) => {
        if (sessionId === "blue") {
          const body = engine.state.players.get("blue")!;
          const target = engine.state.players.get("gold")!;
          const dx = target.x - body.x;
          const dy = target.y - body.y;
          const close = Math.abs(dx) < 40;
          return {
            left: dx < -8,
            right: dx > 8,
            jump: dy !== 0 && body.y > target.y - 40,
            attack: close && body.y <= target.y && body.y + body.height + 28 > target.y,
          };
        }
        return { left: false, right: false, jump: true, attack: false };
      });
      ticks++;
    }

    expect(king.hp).toBe(0);
    expect(engine.state.blueScore).toBe(1);
    expect(engine.state.phase).toBe("playing");

    // Two more kills end the match by military victory.
    for (let kill = 0; kill < KING_KILLS_TO_WIN - 1; kill++) {
      // Wait for the King to respawn.
      const respawnWait = 4000;
      advance(engine, respawnWait, (sessionId) =>
        sessionId === "blue"
          ? { left: false, right: false, jump: false, attack: false }
          : { left: false, right: false, jump: true, attack: false },
      );
      expect(engine.state.phase).toBe("playing");
      expect(engine.state.players.get("gold")!.alive).toBe(true);

      let killTicks = 0;
      while (
        engine.state.phase === "playing" &&
        killTicks < 6000 &&
        engine.state.players.get("gold")!.hp > 0
      ) {
        engine.step(FRAME_MS, (sessionId) => {
          if (sessionId === "blue") {
            const body = engine.state.players.get("blue")!;
            const target = engine.state.players.get("gold")!;
            const dx = target.x - body.x;
            const dy = target.y - body.y;
            return {
              left: dx < -8,
              right: dx > 8,
              jump: dy !== 0 && body.y > target.y - 40,
              attack:
                Math.abs(dx) < 40 && body.y <= target.y && body.y + body.height + 28 > target.y,
            };
          }
          return { left: false, right: false, jump: true, attack: false };
        });
        killTicks++;
      }
    }

    expect(engine.state.phase).toBe("gameover");
    expect(engine.state.winner).toBe("blue");
    expect(engine.state.winCondition).toBe("military");
    expect(engine.state.blueScore).toBe(KING_KILLS_TO_WIN);

    // Joining a finished room is rejected.
    expect(() => engine.addPlayer("late")).toThrow();

    advance(engine, GAMEOVER_DURATION_MS + FRAME_MS);
    expect(engine.state.phase).toBe("lobby");
    expect(engine.state.blueScore).toBe(0);
    expect(engine.state.goldScore).toBe(0);
    expect(engine.state.winner).toBe("");
    expect(engine.state.players.get("blue")!.alive).toBe(true);
    expect(engine.state.players.get("blue")!.hp).toBe(1);
  });

  it("awards the opposing team a King kill when a King leaves a live match", () => {
    const engine = new MatchEngine();
    engine.addPlayer("blue");
    engine.addPlayer("gold");
    engine.command("gold", { type: "selectRole", role: "king" });
    startPlaying(engine);

    engine.state.blueScore = KING_KILLS_TO_WIN - 1;
    engine.removePlayer("gold");

    expect(engine.state.blueScore).toBe(KING_KILLS_TO_WIN);
    expect(engine.state.phase).toBe("gameover");
    expect(engine.state.winner).toBe("blue");
    expect(engine.state.winCondition).toBe("military");
  });

  it("turns an unconfirmed pending late joiner into a lobby player on reset", () => {
    const engine = new MatchEngine();
    engine.addPlayer("a");
    engine.addPlayer("b");
    engine.command("b", { type: "selectRole", role: "king" });
    startPlaying(engine);
    engine.addPlayer("late");
    expect(engine.state.players.get("late")!.pending).toBe(true);
    expect(engine.state.players.get("late")!.alive).toBe(false);

    engine.state.blueScore = KING_KILLS_TO_WIN - 1;
    engine.removePlayer("b");
    expect(engine.state.phase).toBe("gameover");
    advance(engine, GAMEOVER_DURATION_MS + FRAME_MS);

    expect(engine.state.phase).toBe("lobby");
    const late = engine.state.players.get("late")!;
    expect(late.pending).toBe(false);
    expect(late.alive).toBe(true);
    expect(late.hp).toBe(late.maxHp);

    engine.command("a", { type: "startGame" });
    advance(engine, COUNTDOWN_DURATION * 1000 + FRAME_MS);
    expect(engine.state.phase).toBe("playing");
    expect(engine.state.players.get("late")!.alive).toBe(true);
  });

  it("awards an economic victory after delivering the resource threshold", () => {
    const engine = new MatchEngine();
    engine.addPlayer("a");
    engine.command("a", { type: "selectRole", role: "king" });
    startPlaying(engine);

    const flyer =
      (targetX: number, targetY: number): NextInput =>
      (sessionId) => {
        if (sessionId !== "a") return { left: false, right: false, jump: false, attack: false };
        const body = engine.state.players.get("a")!;
        const input: PhysicsInput = {
          left: body.x > targetX + 6,
          right: body.x < targetX - 6,
          jump: false,
          attack: false,
        };
        if (body.y > targetY + 4) input.jump = true;
        else if (body.y < targetY - 4) input.jump = false;
        else input.jump = body.vy > 0;
        return input;
      };

    const carriedResource = () => {
      let carried: string | undefined;
      engine.state.resources.forEach((resource, id) => {
        if (resource.carriedBy === "a") carried = id;
      });
      return carried;
    };

    while (engine.state.phase === "playing" && engine.state.blueResources < RESOURCE_WIN_SCORE) {
      const body = engine.state.players.get("a")!;

      if (!engine.state.players.get("a")!.carrying) {
        let target: { x: number; y: number } | undefined;
        engine.state.resources.forEach((resource) => {
          if (!target && resource.active && !resource.carriedBy) {
            target = { x: resource.x, y: resource.y };
          }
        });
        expect(target).toBeDefined();
        const targetX = target!.x - body.width / 2;
        const targetY = target!.y - body.height / 2;
        for (let tick = 0; tick < 3000 && !engine.state.players.get("a")!.carrying; tick++) {
          engine.step(FRAME_MS, flyer(targetX, targetY));
        }
      }
      expect(carriedResource()).toBeDefined();

      const delivered = engine.state.blueResources;
      const base = TEAM_BASES.blue;
      const baseX = base.markerX - body.width / 2;
      const baseY = 656 - body.height;
      for (
        let tick = 0;
        tick < 3000 && engine.state.phase === "playing" && engine.state.blueResources === delivered;
        tick++
      ) {
        engine.step(FRAME_MS, flyer(baseX, baseY));
      }
      expect(engine.state.blueResources).toBe(delivered + 1);
    }

    expect(engine.state.phase).toBe("gameover");
    expect(engine.state.winner).toBe("blue");
    expect(engine.state.winCondition).toBe("economic");
  });
});
