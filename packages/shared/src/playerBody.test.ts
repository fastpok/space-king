import { describe, expect, it } from "vitest";
import { createBody, type EntityBody } from "./physics.js";
import {
  applyRole,
  type PlayerBodySource,
  type PlayerBodyTarget,
  readPlayerIntoBody,
  resetBody,
  writeBodyToPlayer,
} from "./playerBody.js";
import { ROLE_CONFIG } from "./roles.js";

function bodyWithTransientState(): EntityBody {
  const body = createBody("p1", 100, 200, "soldier");
  body.x = 150;
  body.y = 170;
  body.vx = 12;
  body.vy = -8;
  body.onGround = true;
  body.facingRight = false;
  body.hp = 0;
  body.attackCooldown = 300;
  body.dashTimer = 120;
  body.thrusting = true;
  body.respawnTimer = 900;
  body.spawnX = 40;
  body.spawnY = 60;
  return body;
}

describe("player body", () => {
  it("mirrors every synced field through writeBodyToPlayer", () => {
    const body = bodyWithTransientState();
    const player: PlayerBodyTarget = {
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      width: 0,
      height: 0,
      onGround: false,
      hp: 0,
      maxHp: 0,
      damage: 0,
      moveSpeed: 0,
      attackCooldown: 0,
      dashTimer: 0,
      thrusting: false,
      facingRight: true,
      respawnTimer: 0,
      spawnX: 0,
      spawnY: 0,
    };

    writeBodyToPlayer(body, player);

    expect(player).toEqual({
      x: 150,
      y: 170,
      vx: 12,
      vy: -8,
      width: body.width,
      height: body.height,
      onGround: true,
      hp: 0,
      maxHp: body.maxHp,
      damage: body.damage,
      moveSpeed: body.moveSpeed,
      attackCooldown: 300,
      dashTimer: 120,
      thrusting: true,
      facingRight: false,
      respawnTimer: 900,
      spawnX: 40,
      spawnY: 60,
    });
  });

  it("round-trips every synced field through readPlayerIntoBody", () => {
    const player: PlayerBodySource = {
      x: 11,
      y: 22,
      vx: 33,
      vy: -44,
      width: 55,
      height: 66,
      onGround: true,
      role: "worker",
      hp: 7,
      maxHp: 9,
      damage: 2,
      moveSpeed: 120,
      attackCooldown: 45,
      dashTimer: 67,
      thrusting: true,
      facingRight: false,
      respawnTimer: 89,
      spawnX: 101,
      spawnY: 202,
    };
    const body = createBody("p1", 0, 0, "soldier");

    readPlayerIntoBody(player, body);

    expect(body.role).toBe("worker");
    const written: PlayerBodyTarget = {
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      width: 0,
      height: 0,
      onGround: false,
      hp: 0,
      maxHp: 0,
      damage: 0,
      moveSpeed: 0,
      attackCooldown: 0,
      dashTimer: 0,
      thrusting: false,
      facingRight: true,
      respawnTimer: 0,
      spawnX: 0,
      spawnY: 0,
    };
    writeBodyToPlayer(body, written);
    const expected = { ...player } as Record<string, unknown>;
    delete expected.role;
    expect(written).toEqual(expected);
  });

  it("falls back to soldier for malformed role strings", () => {
    const player: PlayerBodySource = {
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      width: 0,
      height: 0,
      onGround: false,
      role: "wizard",
      hp: 1,
      maxHp: 1,
      damage: 1,
      moveSpeed: 1,
      attackCooldown: 0,
      dashTimer: 0,
      thrusting: false,
      facingRight: true,
      respawnTimer: 0,
      spawnX: 0,
      spawnY: 0,
    };
    const body = createBody("p1", 0, 0, "worker");

    readPlayerIntoBody(player, body);

    expect(body.role).toBe("soldier");
  });

  it("applyRole copies all role-derived stats", () => {
    const body = createBody("p1", 0, 0, "soldier");

    applyRole(body, "king");

    const cfg = ROLE_CONFIG.king;
    expect(body.role).toBe("king");
    expect(body.hp).toBe(cfg.hp);
    expect(body.maxHp).toBe(cfg.hp);
    expect(body.moveSpeed).toBe(cfg.moveSpeed);
    expect(body.width).toBe(cfg.hitboxW);
    expect(body.height).toBe(cfg.hitboxH);
    expect(body.damage).toBe(cfg.damage);
  });

  it("resetBody clears momentum, timers and transient flags", () => {
    const body = bodyWithTransientState();

    resetBody(body);

    expect(body.x).toBe(40);
    expect(body.y).toBe(60);
    expect(body.vx).toBe(0);
    expect(body.vy).toBe(0);
    expect(body.hp).toBe(body.maxHp);
    expect(body.onGround).toBe(false);
    expect(body.thrusting).toBe(false);
    expect(body.attackCooldown).toBe(0);
    expect(body.dashTimer).toBe(0);
    expect(body.respawnTimer).toBe(0);
    expect(body.facingRight).toBe(true); // spawnX 40 is on the left half
  });

  it("resetBody faces toward the arena center for a right-side spawn", () => {
    const body = createBody("p1", 100, 100, "soldier");
    body.facingRight = false;
    body.spawnX = 1200;
    body.spawnY = 100;

    resetBody(body);

    expect(body.facingRight).toBe(false);
  });
});
