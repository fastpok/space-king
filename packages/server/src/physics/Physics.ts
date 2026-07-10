import { TILE_SIZE, PLAYER_SIZE, GRAVITY, MOVE_SPEED, JUMP_VELOCITY, MAP_WIDTH, MAP_HEIGHT } from "@slayer-king/shared";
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
}

export function createBody(id: string, x: number, y: number): EntityBody {
  return {
    id,
    x,
    y,
    vx: 0,
    vy: 0,
    width: PLAYER_SIZE,
    height: PLAYER_SIZE,
    onGround: false,
  };
}

export function applyInput(body: EntityBody, input: { left: boolean; right: boolean; jump: boolean }): void {
  if (input.left) body.vx = -MOVE_SPEED;
  else if (input.right) body.vx = MOVE_SPEED;
  else body.vx = 0;

  if (input.jump && body.onGround) {
    body.vy = JUMP_VELOCITY;
  }
}

export function stepPhysics(body: EntityBody, map: MapData, dt: number): void {
  body.vy += GRAVITY * dt;

  body.x += body.vx * dt;
  resolveCollision(body, map, true);

  body.y += body.vy * dt;
  body.onGround = false;
  resolveCollision(body, map, false);

  if (body.y > MAP_HEIGHT) {
    body.y = MAP_HEIGHT - body.height;
    body.vy = 0;
    body.onGround = true;
  }
  if (body.x < 0) body.x = 0;
  if (body.x > MAP_WIDTH - body.width) body.x = MAP_WIDTH - body.width;
}

function resolveCollision(body: EntityBody, map: MapData, horizontal: boolean): void {
  const left = Math.floor(body.x / TILE_SIZE);
  const right = Math.floor((body.x + body.width - 1) / TILE_SIZE);
  const top = Math.floor(body.y / TILE_SIZE);
  const bottom = Math.floor((body.y + body.height - 1) / TILE_SIZE);

  let bestTile: { tx: number; ty: number } | null = null;

  for (let ty = top; ty <= bottom; ty++) {
    for (let tx = left; tx <= right; tx++) {
      if (!map.isSolid(tx, ty)) continue;
      if (!bestTile) {
        bestTile = { tx, ty };
        continue;
      }
      if (horizontal) {
        if (body.vx > 0 && tx < bestTile.tx) bestTile = { tx, ty };
        if (body.vx < 0 && tx > bestTile.tx) bestTile = { tx, ty };
      } else {
        if (body.vy > 0 && ty < bestTile.ty) bestTile = { tx, ty };
        if (body.vy < 0 && ty > bestTile.ty) bestTile = { tx, ty };
      }
    }
  }

  if (!bestTile) return;

  const tileX = bestTile.tx * TILE_SIZE;
  const tileY = bestTile.ty * TILE_SIZE;

  if (horizontal) {
    if (body.vx > 0) {
      body.x = tileX - body.width;
    } else {
      body.x = tileX + TILE_SIZE;
    }
    body.vx = 0;
  } else {
    if (body.vy > 0) {
      body.y = tileY - body.height;
      body.vy = 0;
      body.onGround = true;
    } else {
      body.y = tileY + TILE_SIZE;
      body.vy = 0;
    }
  }
}
