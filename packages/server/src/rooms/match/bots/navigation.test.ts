import {
  createBody,
  type EntityBody,
  FLOOR_TOP_Y,
  getTeamBase,
  getTeamSpawn,
  LEVEL_MAP_DATA,
  MAP_WIDTH,
  RESOURCE_SPAWNS,
  ROLE_CONFIG,
  stepBody,
  TICK_RATE,
} from "@space-king/shared";
import { describe, expect, it } from "vitest";
import { FlyerNavigator } from "./navigation/flyer.js";
import { canWorkerReachPoint, debugWorkerGraph, WorkerNavigator } from "./navigation/worker.js";
import { platformUnder } from "./navigation/workerGraph.js";

const FRAME_MS = 1000 / 60;

function stepNavigator(
  body: EntityBody,
  ticks: number,
  navigator: FlyerNavigator | WorkerNavigator,
  goal: { x: number; y: number },
): number {
  for (let tick = 0; tick < ticks; tick++) {
    const command =
      navigator instanceof FlyerNavigator
        ? navigator.tick(body, LEVEL_MAP_DATA, FRAME_MS)
        : navigator.tick(body);
    stepBody(body, LEVEL_MAP_DATA, command, TICK_RATE);
    const cx = body.x + body.width / 2;
    const cy = body.y + body.height / 2;
    if (Math.hypot(cx - goal.x, cy - goal.y) <= 14) return tick;
  }
  return -1;
}

describe("worker navigation graph", () => {
  it("reaches every floor/dock resource and both bases, but not the midair resource", () => {
    expect(canWorkerReachPoint(RESOURCE_SPAWNS[0].x, RESOURCE_SPAWNS[0].y)).toBe(true);
    expect(canWorkerReachPoint(RESOURCE_SPAWNS[1].x, RESOURCE_SPAWNS[1].y)).toBe(false);
    expect(canWorkerReachPoint(RESOURCE_SPAWNS[2].x, RESOURCE_SPAWNS[2].y)).toBe(true);
    expect(canWorkerReachPoint(RESOURCE_SPAWNS[3].x, RESOURCE_SPAWNS[3].y)).toBe(true);
    for (const team of ["blue", "gold"] as const) {
      const base = getTeamBase(team);
      expect(canWorkerReachPoint(base.markerX, FLOOR_TOP_Y - 24)).toBe(true);
    }
  });

  it("has a connected multi-hop route from the floor to upper docks", () => {
    const graph = debugWorkerGraph();
    const blueFirst = graph.byId.get("blue-dock-0")!;
    const blueSecond = graph.byId.get("blue-dock-1")!;
    const goalX = (blueSecond.x1 + blueSecond.x2) / 2;
    const goalY = blueSecond.y - 24;
    expect(canWorkerReachPoint(goalX, goalY)).toBe(true);

    const blueSpawn = getTeamSpawn("blue", ROLE_CONFIG.worker.hitboxW);
    const body = createBody(
      "worker",
      blueSpawn.x,
      FLOOR_TOP_Y - ROLE_CONFIG.worker.hitboxH,
      "worker",
    );
    // Let the body settle onto the floor.
    for (let i = 0; i < 5; i++) stepBody(body, LEVEL_MAP_DATA, null, TICK_RATE);
    expect(body.onGround).toBe(true);

    const navigator = new WorkerNavigator();
    navigator.setGoal(goalX, goalY);
    const reachedTick = stepNavigator(body, 1800, navigator, { x: goalX, y: goalY });
    expect(reachedTick).toBeGreaterThanOrEqual(0);
    expect(blueFirst.y).toBeGreaterThan(blueSecond.y);
  });

  it("keeps the worker on a platform while any part of its body still overlaps it", () => {
    const graph = debugWorkerGraph();
    const dock = graph.byId.get("blue-dock-1")!;
    const body = {
      x: dock.x1 - ROLE_CONFIG.worker.hitboxW / 2 - 0.33,
      y: dock.y - ROLE_CONFIG.worker.hitboxH,
      width: ROLE_CONFIG.worker.hitboxW,
      height: ROLE_CONFIG.worker.hitboxH,
      onGround: true,
    };
    expect(platformUnder(body)?.id).toBe("blue-dock-1");
  });

  it("mirrors every worker graph edge between blue and gold", () => {
    const graph = debugWorkerGraph();
    const mirrorId = (id: string) => {
      if (id.startsWith("blue-dock-")) return id.replace("blue-dock-", "gold-dock-");
      if (id.startsWith("gold-dock-")) return id.replace("gold-dock-", "blue-dock-");
      return id;
    };
    const workerWidth = ROLE_CONFIG.worker.hitboxW;
    for (const platform of graph.platforms) {
      if (platform.id.startsWith("gold-")) continue;
      const edges = graph.edges.get(platform.id) ?? [];
      for (const edge of edges) {
        const mirrored = graph.edges
          .get(mirrorId(platform.id))
          ?.find(
            (candidate) =>
              candidate.to === mirrorId(edge.to) &&
              candidate.jump === edge.jump &&
              candidate.dir === -edge.dir,
          );
        expect(mirrored, `${platform.id} -> ${edge.to}`).toBeDefined();
        expect(mirrored!.takeoffX).toBeCloseTo(MAP_WIDTH - workerWidth - edge.takeoffX);
        expect(mirrored!.ticks).toBe(edge.ticks);
      }
    }
  });

  it("walks off the upper dock down to the floor base for both teams", () => {
    for (const team of ["blue", "gold"] as const) {
      const graph = debugWorkerGraph();
      const dock = graph.byId.get(`${team}-dock-1`)!;
      const base = getTeamBase(team);
      const goal = { x: base.markerX, y: FLOOR_TOP_Y - ROLE_CONFIG.worker.hitboxH / 2 };
      const body = createBody(
        "worker",
        dock.x1 + 32,
        dock.y - ROLE_CONFIG.worker.hitboxH,
        "worker",
      );
      for (let i = 0; i < 5; i++) stepBody(body, LEVEL_MAP_DATA, null, TICK_RATE);
      expect(body.onGround).toBe(true);

      const navigator = new WorkerNavigator();
      navigator.setGoal(goal.x, goal.y);
      const reachedTick = stepNavigator(body, 1800, navigator, goal);
      expect(reachedTick, `${team} worker walked off dock`).toBeGreaterThanOrEqual(0);
      expect(body.y + body.height).toBe(FLOOR_TOP_Y);
    }
  });
});

describe("flyer navigation", () => {
  it("reaches resource pickup spots and bases for both flying roles", () => {
    for (const role of ["king", "soldier"] as const) {
      const spawnPoint = getTeamSpawn("blue", ROLE_CONFIG[role].hitboxW);
      const body = createBody("flyer", spawnPoint.x, spawnPoint.y, role);
      const navigator = new FlyerNavigator();
      for (const spawn of RESOURCE_SPAWNS) {
        const goal = {
          x: spawn.x,
          y: spawn.y - (role === "king" ? 16 : 0),
        };
        navigator.reset();
        navigator.setGoal(goal.x, goal.y);
        body.x = spawnPoint.x;
        body.y = spawnPoint.y;
        body.vx = 0;
        body.vy = 0;
        const tick = stepNavigator(body, 1500, navigator, goal);
        expect(tick, `${role} resource ${spawn.x},${spawn.y}`).toBeGreaterThanOrEqual(0);
      }
    }
  });
});
