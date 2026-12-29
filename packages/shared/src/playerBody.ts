import { MAP_WIDTH } from "./constants.js";
import type { EntityBody } from "./physics.js";
import { decodeRole, ROLE_CONFIG, type RoleKey } from "./roles.js";

// The physics fields mirrored between the authoritative body and the
// networked schema. Kept in one list so the server writer and client reader
// cannot drift apart.
const SYNCED_FIELDS = [
  "x",
  "y",
  "vx",
  "vy",
  "width",
  "height",
  "onGround",
  "hp",
  "maxHp",
  "damage",
  "moveSpeed",
  "attackCooldown",
  "dashTimer",
  "thrusting",
  "facingRight",
  "respawnTimer",
  "spawnX",
  "spawnY",
] as const;

type SyncedField = (typeof SYNCED_FIELDS)[number];

export type PlayerBodySource = {
  [K in SyncedField]: EntityBody[K];
} & { role: string };

export type PlayerBodyTarget = {
  [K in SyncedField]: EntityBody[K];
};

export function applyRole(body: EntityBody, role: RoleKey): void {
  const cfg = ROLE_CONFIG[role];
  body.role = role;
  body.hp = cfg.hp;
  body.maxHp = cfg.hp;
  body.moveSpeed = cfg.moveSpeed;
  body.width = cfg.hitboxW;
  body.height = cfg.hitboxH;
  body.damage = cfg.damage;
}

// Put a body back at its spawn point with a clean slate: full HP, no
// momentum, no attack/dash/respawn timers, not thrusting. Used when a match
// starts, a player respawns, or the room returns to the lobby.
export function resetBody(body: EntityBody): void {
  body.x = body.spawnX;
  body.y = body.spawnY;
  body.vx = 0;
  body.vy = 0;
  body.hp = body.maxHp;
  body.onGround = false;
  body.facingRight = body.spawnX < MAP_WIDTH / 2;
  body.thrusting = false;
  body.attackCooldown = 0;
  body.dashTimer = 0;
  body.respawnTimer = 0;
}

type SyncedRecord = Record<SyncedField, number | boolean>;

export function writeBodyToPlayer(body: EntityBody, player: PlayerBodyTarget): void {
  const source = body as unknown as SyncedRecord;
  const target = player as unknown as SyncedRecord;
  for (const field of SYNCED_FIELDS) {
    target[field] = source[field];
  }
}

export function readPlayerIntoBody(player: PlayerBodySource, body: EntityBody): void {
  const source = player as unknown as SyncedRecord;
  const target = body as unknown as SyncedRecord;
  for (const field of SYNCED_FIELDS) {
    target[field] = source[field];
  }
  body.role = decodeRole(player.role);
}
