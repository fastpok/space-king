import { describe, expect, it } from "vitest";
import {
  BASE_ZONE_WIDTH,
  FLOOR_TOP_Y,
  MAP_WIDTH,
  createBody,
} from "@space-king/shared";
import { isInPickupRange, isInsideTeamBase } from "./resources.js";

function standingBody(teamX: number) {
  // Feet exactly on the floor: only the x coordinate decides the base zone.
  return createBody("player", teamX, FLOOR_TOP_Y - 62, "soldier");
}

describe("isInsideTeamBase", () => {
  it("accepts the blue base marker", () => {
    expect(isInsideTeamBase(standingBody(BASE_ZONE_WIDTH / 2), "blue")).toBe(true);
  });

  it("accepts the gold base marker", () => {
    expect(isInsideTeamBase(standingBody(MAP_WIDTH - BASE_ZONE_WIDTH / 2), "gold")).toBe(true);
  });

  it("rejects the opposite base", () => {
    expect(isInsideTeamBase(standingBody(BASE_ZONE_WIDTH / 2), "gold")).toBe(false);
    expect(isInsideTeamBase(standingBody(MAP_WIDTH - BASE_ZONE_WIDTH / 2), "blue")).toBe(false);
  });

  it("rejects a body above the delivery zone", () => {
    const body = standingBody(BASE_ZONE_WIDTH / 2);
    body.y = FLOOR_TOP_Y - 88 - body.height;
    expect(isInsideTeamBase(body, "blue")).toBe(false);
  });
});

describe("isInPickupRange", () => {
  it("accepts a resource at the body center", () => {
    const body = standingBody(200);
    const resource = { x: body.x + body.width / 2, y: body.y + body.height / 2 };
    expect(isInPickupRange(body, resource)).toBe(true);
  });

  it("rejects a resource outside the pickup radius", () => {
    const body = standingBody(200);
    const resource = { x: body.x + body.width / 2 + 21, y: body.y + body.height / 2 };
    expect(isInPickupRange(body, resource)).toBe(false);
  });
});
