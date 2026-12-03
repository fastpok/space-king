import { describe, expect, it } from "vitest";
import { MAP_HEIGHT, MAP_WIDTH, BASE_ZONE_WIDTH } from "./constants.js";
import { RESOURCE_SPAWNS, TEAM_BASES, getTeamBase } from "./map.js";

describe("team bases", () => {
  it("mirrors the blue and gold markers around the map center", () => {
    expect(TEAM_BASES.gold.markerX).toBeCloseTo(MAP_WIDTH - TEAM_BASES.blue.markerX);
    expect(TEAM_BASES.blue.markerX).toBeLessThan(MAP_WIDTH / 2);
    expect(TEAM_BASES.gold.markerX).toBeGreaterThan(MAP_WIDTH / 2);
  });

  it("spawns each team inside its own delivery zone", () => {
    expect(TEAM_BASES.blue.spawnX).toBeLessThan(BASE_ZONE_WIDTH);
    expect(TEAM_BASES.gold.spawnX).toBeGreaterThan(MAP_WIDTH - BASE_ZONE_WIDTH);
    expect(TEAM_BASES.blue.spawnY).toBe(MAP_HEIGHT / 2);
    expect(TEAM_BASES.gold.spawnY).toBe(MAP_HEIGHT / 2);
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
