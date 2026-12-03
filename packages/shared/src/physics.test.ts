import { describe, it, expect } from "vitest";
import { createBody, applyInput, stepPhysics, stepBody, type EntityBody } from "./physics.js";
import { ROLE_CONFIG } from "./roles.js";
import { GRAVITY, MAX_FALL_SPEED, MAX_ASCEND_SPEED, DASH_SPEED, WORKER_JUMP_VELOCITY, TILE_SIZE } from "./constants.js";
import type { MapData } from "./map.js";

const NO_INPUT = { left: false, right: false, jump: false, attack: false };

// No solid tiles anywhere -- isolates gravity/thrust/dash from collision resolution.
const OPEN_MAP: MapData = { tiles: [], cols: 0, rows: 0, isSolid: () => false };

// A single solid floor row at `floorRow`, otherwise open -- for ground-collision tests.
function floorMap(floorRow: number): MapData {
  return { tiles: [], cols: 0, rows: 0, isSolid: (_col, row) => row === floorRow };
}

describe("createBody", () => {
  it("pulls stats from ROLE_CONFIG for the given role", () => {
    const king = createBody("a", 0, 0, "king");
    expect(king.hp).toBe(ROLE_CONFIG.king.hp);
    expect(king.width).toBe(ROLE_CONFIG.king.hitboxW);
    expect(king.height).toBe(ROLE_CONFIG.king.hitboxH);
    expect(king.moveSpeed).toBe(ROLE_CONFIG.king.moveSpeed);
  });

  it("defaults to soldier", () => {
    const body = createBody("a", 0, 0);
    expect(body.hp).toBe(ROLE_CONFIG.soldier.hp);
  });
});

describe("gravity", () => {
  it("accelerates a non-thrusting body downward, capped at MAX_FALL_SPEED", () => {
    const body = createBody("a", 0, 0, "soldier");
    const dt = 1 / 60;

    stepPhysics(body, OPEN_MAP, dt);
    expect(body.vy).toBeCloseTo(GRAVITY * dt);

    // Enough ticks to reach the cap, but not so many the body falls out the
    // bottom of the (boundless, in OPEN_MAP) world -- stepPhysics treats
    // crossing MAP_HEIGHT as landing on an implicit floor and zeroes vy,
    // which would otherwise make this test measure that clamp instead.
    for (let i = 0; i < 100; i++) stepPhysics(body, OPEN_MAP, dt);
    expect(body.vy).toBe(MAX_FALL_SPEED);
  });
});

describe("jetpack flight", () => {
  it("only applies thrust for roles with canFly", () => {
    const king = createBody("a", 100, 100, "king");
    applyInput(king, { ...NO_INPUT, jump: true });
    expect(king.thrusting).toBe(true);

    const worker = createBody("b", 100, 100, "worker");
    applyInput(worker, { ...NO_INPUT, jump: true });
    expect(worker.thrusting).toBe(false);
  });

  it("ascends while thrusting, capped at -MAX_ASCEND_SPEED", () => {
    // Starts well below y=0 so the ascent doesn't cross the top-of-world
    // clamp (which would zero vy the same way the fall test's bottom clamp
    // does) before the speed cap is reached.
    const body = createBody("a", 100, 200, "soldier");

    const dt = 1 / 60;
    for (let i = 0; i < 20; i++) {
      applyInput(body, { ...NO_INPUT, jump: true });
      stepPhysics(body, OPEN_MAP, dt);
    }
    expect(body.vy).toBe(-MAX_ASCEND_SPEED);
  });
});

describe("worker plain jump", () => {
  it("impulses upward once when grounded, and only Worker has canJump", () => {
    const worker = createBody("a", 100, 0, "worker");
    worker.onGround = true;
    applyInput(worker, { ...NO_INPUT, jump: true });
    expect(worker.vy).toBe(WORKER_JUMP_VELOCITY);

    const soldier = createBody("b", 100, 0, "soldier");
    soldier.onGround = true;
    applyInput(soldier, { ...NO_INPUT, jump: true });
    expect(soldier.vy).not.toBe(WORKER_JUMP_VELOCITY);
  });

  it("does nothing while airborne", () => {
    const worker = createBody("a", 100, 0, "worker");
    worker.onGround = false;
    worker.vy = 42;
    applyInput(worker, { ...NO_INPUT, jump: true });
    expect(worker.vy).toBe(42);
  });
});

describe("dash attack", () => {
  it("pins vy to DASH_SPEED for the duration and blocks a re-trigger via cooldown", () => {
    const body = createBody("a", 100, 100, "soldier");
    applyInput(body, { ...NO_INPUT, attack: true });
    expect(body.dashTimer).toBeGreaterThan(0);
    expect(body.attackCooldown).toBeGreaterThan(0);

    stepPhysics(body, OPEN_MAP, 1 / 60);
    expect(body.vy).toBe(DASH_SPEED);

    // Still on cooldown -- a second attack press this tick must not restart the dash timer.
    const timerBefore = body.dashTimer;
    applyInput(body, { ...NO_INPUT, attack: true });
    expect(body.dashTimer).toBe(timerBefore);
  });

  it("only triggers for roles with canAttack", () => {
    const worker = createBody("a", 100, 100, "worker");
    applyInput(worker, { ...NO_INPUT, attack: true });
    expect(worker.dashTimer).toBe(0);
  });

  it("does not start a dive or burn cooldown while grounded", () => {
    const body = createBody("a", 100, 100, "soldier");
    body.onGround = true;
    applyInput(body, { ...NO_INPUT, attack: true });
    expect(body.dashTimer).toBe(0);
    expect(body.attackCooldown).toBe(0);
  });

  it("clears the dash on landing instead of re-pinning into the floor", () => {
    const startY = TILE_SIZE * 5 - ROLE_CONFIG.soldier.hitboxH - 1;
    const body = createBody("a", 100, startY, "soldier");
    applyInput(body, { ...NO_INPUT, attack: true });
    // Floor at row 5: a couple of dashing ticks should land the body and clear dashTimer.
    const map = floorMap(5);
    for (let i = 0; i < 30 && body.dashTimer > 0; i++) stepPhysics(body, map, 1 / 60);
    expect(body.onGround).toBe(true);
    expect(body.dashTimer).toBe(0);
  });
});

describe("ground collision", () => {
  it("stops a falling body on a solid tile and sets onGround", () => {
    const body = createBody("a", 0, 0, "soldier");
    // Row 20, not row 3: a soldier's 62px-tall hitbox starting at y=0 already
    // extends past row 3 (48px) before it even falls, which isn't a floor
    // landing, just a body spawned inside the tile.
    const map = floorMap(20);

    for (let i = 0; i < 60; i++) stepPhysics(body, map, 1 / 60);

    expect(body.onGround).toBe(true);
    expect(body.vy).toBe(0);
    expect(body.y).toBe(20 * TILE_SIZE - body.height);
  });
});

describe("stepBody", () => {
  it("still applies physics (gravity) even with a null input", () => {
    const body = createBody("a", 0, 0, "soldier");
    stepBody(body, OPEN_MAP, null, 1 / 60);
    expect(body.vy).toBeGreaterThan(0);
  });

  it("applies input then steps physics in one call, matching the two calls it replaces", () => {
    const viaHelper = createBody("a", 100, 0, "soldier");
    stepBody(viaHelper, OPEN_MAP, { ...NO_INPUT, right: true }, 1 / 60);

    const viaTwoCalls = createBody("a", 100, 0, "soldier");
    applyInput(viaTwoCalls, { ...NO_INPUT, right: true });
    stepPhysics(viaTwoCalls, OPEN_MAP, 1 / 60);

    expect(viaHelper).toEqual(viaTwoCalls);
  });
});
