import { TILE_SIZE, PLAYER_SIZE, GRAVITY, JUMP_VELOCITY, MAP_WIDTH, MAP_HEIGHT, KING_SPEED, WORKER_SPEED, KING_HP, WORKER_HP, KING_DAMAGE, WORKER_DAMAGE } from "@slayer-king/shared";
import type { MapData } from "../map/MapData";

export interface EntityBody {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  width: number;
  height: number;
  onGround: boolean;
  role: "king" | "worker";
  hp: number;
  maxHp: number;
  damage: number;
  moveSpeed: number;
  attackCooldown: number;
  facingRight: boolean;
  respawnTimer: number;
  spawnX: number;
  spawnY: number;
}

export function createBody(id: string, x: number, y: number, role: "king" | "worker"): EntityBody {
  return {
    id, x, y,
    vx: 0, vy: 0,
    width: PLAYER_SIZE, height: PLAYER_SIZE,
    onGround: false,
    role,
    hp: role === "king" ? KING_HP : WORKER_HP,
    maxHp: role === "king" ? KING_HP : WORKER_HP,
    damage: role === "king" ? KING_DAMAGE : WORKER_DAMAGE,
    moveSpeed: role === "king" ? KING_SPEED : WORKER_SPEED,
    attackCooldown: 0,
    facingRight: x < MAP_WIDTH / 2,
    respawnTimer: 0,
    spawnX: x,
    spawnY: y,
  };
}

export function applyInput(body: EntityBody, input: { left: boolean; right: boolean; jump: boolean; attack: boolean }): void {
  if (input.left) {
    body.vx = -body.moveSpeed;
    body.facingRight = false;
  } else if (input.right) {
    body.vx = body.moveSpeed;
    body.facingRight = true;
  } else {
    body.vx = 0;
  }

  if (input.jump && body.onGround) {
    body.vy = JUMP_VELOCITY;
  }
}

export function stepPhysics(body: EntityBody, map: MapData, dt: number): void {
  body.vy += GRAVITY * dt;

  body.x += body.vx * dt;
  resolveHorizontal(body, map);

  body.y += body.vy * dt;
  body.onGround = false;
  if (body.vy >= 0) {
    resolveGround(body, map);
  } else {
    resolveCeiling(body, map);
  }

  if (body.y > MAP_HEIGHT) {
    body.y = MAP_HEIGHT - body.height;
    body.vy = 0;
    body.onGround = true;
  }
  if (body.x < 0) body.x = 0;
  if (body.x > MAP_WIDTH - body.width) body.x = MAP_WIDTH - body.width;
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
