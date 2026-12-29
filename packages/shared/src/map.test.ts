import { describe, expect, it } from "vitest";
import { BASE_ZONE_WIDTH, MAP_HEIGHT, MAP_WIDTH, TICK_RATE, TILE_SIZE } from "./constants.js";
import {
  DOCKS,
  FLOOR_TOP_Y,
  getTeamBase,
  getTeamSpawn,
  LEVEL_MAP_DATA,
  RESOURCE_SPAWNS,
  TEAM_BASES,
} from "./map.js";
import { createBody, stepBody } from "./physics.js";
import { ROLE_CONFIG } from "./roles.js";

describe("team bases", () => {
  it("mirrors the blue and gold markers around the map center", () => {
    expect(TEAM_BASES.gold.markerX).toBeCloseTo(MAP_WIDTH - TEAM_BASES.blue.markerX);
    expect(TEAM_BASES.blue.markerX).toBeLessThan(MAP_WIDTH / 2);
    expect(TEAM_BASES.gold.markerX).toBeGreaterThan(MAP_WIDTH / 2);
  });

  it("spawns each team as an exact mirror image inside its delivery zone", () => {
    for (const role of ["king", "soldier", "worker"] as const) {
      const width = ROLE_CONFIG[role].hitboxW;
      const blue = getTeamSpawn("blue", width);
      const gold = getTeamSpawn("gold", width);
      expect(blue.x).toBeLessThan(BASE_ZONE_WIDTH);
      expect(gold.x + width).toBeGreaterThan(MAP_WIDTH - BASE_ZONE_WIDTH);
      expect(blue.y).toBe(MAP_HEIGHT / 2);
      expect(gold.y).toBe(MAP_HEIGHT / 2);
      expect(gold.x + width).toBe(MAP_WIDTH - blue.x);
    }
  });

  it("resolves unknown team strings to blue instead of undefined", () => {
    expect(getTeamBase("gold")).toBe(TEAM_BASES.gold);
    expect(getTeamBase("blue")).toBe(TEAM_BASES.blue);
    expect(getTeamBase("red")).toBe(TEAM_BASES.blue);
  });
});

describe("resource spawns", () => {
  it("keeps every spawn inside the map", () => {
    for (const spawn of RESOURCE_SPAWNS) {
      expect(spawn.x).toBeGreaterThanOrEqual(0);
      expect(spawn.x).toBeLessThanOrEqual(MAP_WIDTH);
      expect(spawn.y).toBeGreaterThanOrEqual(0);
      expect(spawn.y).toBeLessThanOrEqual(MAP_HEIGHT);
    }
  });

  it("uses a symmetric layout", () => {
    const xs = RESOURCE_SPAWNS.map((spawn) => spawn.x);
    for (const x of xs) {
      const mirrored = xs.includes(MAP_WIDTH - x) || x === MAP_WIDTH / 2;
      expect(mirrored).toBe(true);
    }
  });
});

describe("Orbital Shipyard", () => {
  it("mirrors the solid platforms and leaves the central shaft clear", () => {
    for (const row of LEVEL_MAP_DATA.tiles.slice(0, FLOOR_TOP_Y / TILE_SIZE)) {
      expect(row).toEqual([...row].reverse());
      expect(row[row.length / 2]).toBe(false);
    }
  });

  it.each(["blue", "gold"] as const)("lets a %s worker climb every dock", (team) => {
    const body = createBody("porter", 0, FLOOR_TOP_Y, "worker");
    body.y -= body.height;
    for (const [i, dock] of DOCKS[team].entries()) {
      // Start each jump a short run from the next ledge, alternating direction.
      const right = (i !== 2) === (team === "blue");
      body.x = right
        ? dock.col * TILE_SIZE - 110
        : (dock.col + dock.w) * TILE_SIZE + 110 - body.width;
      stepBody(body, LEVEL_MAP_DATA, null, TICK_RATE);
      expect(body.onGround).toBe(true);
      for (let tick = 0; tick < 100; tick++) {
        stepBody(
          body,
          LEVEL_MAP_DATA,
          { jump: tick === 0, left: !right, right, attack: false },
          TICK_RATE,
        );
        if (body.onGround) break;
      }
      expect(body.onGround).toBe(true);
      expect(body.y + body.height).toBe(dock.row * TILE_SIZE);
      body.vx = 0;
    }
  });
});
