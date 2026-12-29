import {
  ATTACK_COOLDOWN,
  DASH_DURATION_MS,
  DASH_SPEED,
  FLY_THRUST,
  GRAVITY,
  MAP_HEIGHT,
  MAP_WIDTH,
  MAX_ASCEND_SPEED,
  MAX_FALL_SPEED,
  TILE_SIZE,
} from "./constants.js";
import type { MapData } from "./map.js";
import { ROLE_CONFIG, type RoleKey } from "./roles.js";

export interface EntityBody {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  width: number;
  height: number;
  onGround: boolean;
  role: RoleKey;
  hp: number;
  maxHp: number;
  damage: number;
  moveSpeed: number;
  attackCooldown: number;
  dashTimer: number;
  thrusting: boolean;
  facingRight: boolean;
  respawnTimer: number;
  spawnX: number;
  spawnY: number;
}

export function createBody(
  id: string,
  x: number,
  y: number,
  role: RoleKey = "soldier",
): EntityBody {
  const cfg = ROLE_CONFIG[role];
  return {
    id,
    x,
    y,
    vx: 0,
    vy: 0,
    width: cfg.hitboxW,
    height: cfg.hitboxH,
    onGround: false,
    role,
    hp: cfg.hp,
    maxHp: cfg.hp,
    damage: cfg.damage,
    moveSpeed: cfg.moveSpeed,
    attackCooldown: 0,
    dashTimer: 0,
    thrusting: false,
    facingRight: x < MAP_WIDTH / 2,
    respawnTimer: 0,
    spawnX: x,
    spawnY: y,
  };
}

export interface PhysicsInput {
  left: boolean;
  right: boolean;
  jump: boolean;
  attack: boolean;
}

// Predicate shared by physics and the server so both agree on exactly which
// tick starts a dash (including a dash immediately cancelled by landing).
export function canStartDash(body: EntityBody, input: PhysicsInput | null): boolean {
  if (!input) return false;
  const cfg = ROLE_CONFIG[body.role];
  return (
    cfg.canAttack &&
    input.attack &&
    !body.onGround &&
    body.dashTimer <= 0 &&
    body.attackCooldown <= 0
  );
}

export function applyInput(body: EntityBody, input: PhysicsInput): void {
  if (input.left) {
    body.vx = -body.moveSpeed;
    body.facingRight = false;
  } else if (input.right) {
    body.vx = body.moveSpeed;
    body.facingRight = true;
  } else {
    body.vx = 0;
  }

  const cfg = ROLE_CONFIG[body.role];
  body.thrusting = cfg.canFly && input.jump;

  if (cfg.canJump && input.jump && body.onGround) {
    body.vy = cfg.jumpVelocity;
  }

  if (canStartDash(body, input)) {
    body.dashTimer = DASH_DURATION_MS;
    body.attackCooldown = ATTACK_COOLDOWN;
  }
}

export function stepPhysics(body: EntityBody, map: MapData, dt: number): void {
  if (body.attackCooldown > 0) {
    body.attackCooldown = Math.max(0, body.attackCooldown - dt * 1000);
  }

  if (body.dashTimer > 0) {
    body.vy = DASH_SPEED;
    body.dashTimer = Math.max(0, body.dashTimer - dt * 1000);
  } else if (body.thrusting) {
    body.vy = Math.max(body.vy - FLY_THRUST * dt, -MAX_ASCEND_SPEED);
  } else {
    body.vy = Math.min(body.vy + GRAVITY * dt, MAX_FALL_SPEED);
  }

  body.x += body.vx * dt;
  resolveHorizontal(body, map);

  body.y += body.vy * dt;
  body.onGround = false;
  if (body.vy >= 0) {
    resolveGround(body, map);
  } else {
    resolveCeiling(body, map);
  }

  if (body.onGround) {
    body.dashTimer = 0;
  }

  if (body.y > MAP_HEIGHT) {
    body.y = MAP_HEIGHT - body.height;
    body.vy = 0;
    body.onGround = true;
    body.dashTimer = 0;
  }
  if (body.y < 0) {
    body.y = 0;
    body.vy = 0;
  }
  if (body.x < 0) body.x = 0;
  if (body.x > MAP_WIDTH - body.width) body.x = MAP_WIDTH - body.width;
}

// "Advance one tick" -- the one sequence both the server (authority) and the
// client (local prediction) must agree on. `input` is nullable because a
// body always keeps falling/dashing/thrusting under existing state even on
// a tick with no fresh input (e.g. the server's input queue underran); only
// applyInput needs a concrete input to run at all.
export function stepBody(
  body: EntityBody,
  map: MapData,
  input: PhysicsInput | null,
  dt: number,
): void {
  if (input) applyInput(body, input);
  stepPhysics(body, map, dt);
}

function resolveHorizontal(body: EntityBody, map: MapData): void {
  const top = Math.floor(body.y / TILE_SIZE);
  const bottom = Math.floor((body.y + body.height - 1) / TILE_SIZE);

  if (body.vx > 0) {
    const right = Math.floor((body.x + body.width) / TILE_SIZE);
    for (let ty = top; ty <= bottom; ty++) {
      if (map.isSolid(right, ty)) {
        body.x = right * TILE_SIZE - body.width;
        body.vx = 0;
        return;
      }
    }
  } else if (body.vx < 0) {
    const left = Math.floor(body.x / TILE_SIZE);
    for (let ty = top; ty <= bottom; ty++) {
      if (map.isSolid(left, ty)) {
        body.x = (left + 1) * TILE_SIZE;
        body.vx = 0;
        return;
      }
    }
  }
}

function resolveGround(body: EntityBody, map: MapData): void {
  const bottom = Math.floor((body.y + body.height) / TILE_SIZE);
  const left = Math.floor(body.x / TILE_SIZE);
  const right = Math.floor((body.x + body.width - 1) / TILE_SIZE);

  for (let tx = left; tx <= right; tx++) {
    if (map.isSolid(tx, bottom)) {
      body.y = bottom * TILE_SIZE - body.height;
      body.vy = 0;
      body.onGround = true;
      return;
    }
  }
}

function resolveCeiling(body: EntityBody, map: MapData): void {
  const top = Math.floor(body.y / TILE_SIZE);
  const left = Math.floor(body.x / TILE_SIZE);
  const right = Math.floor((body.x + body.width - 1) / TILE_SIZE);

  for (let tx = left; tx <= right; tx++) {
    if (map.isSolid(tx, top)) {
      body.y = (top + 1) * TILE_SIZE;
      body.vy = 0;
      return;
    }
  }
}
