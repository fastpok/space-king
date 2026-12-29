import {
  KING_DAMAGE,
  KING_FRAME_HEIGHT,
  KING_FRAME_WIDTH,
  KING_HITBOX_HEIGHT,
  KING_HITBOX_WIDTH,
  KING_HP,
  KING_SPEED,
  SOLDIER_DAMAGE,
  SOLDIER_FRAME_HEIGHT,
  SOLDIER_FRAME_WIDTH,
  SOLDIER_HITBOX_HEIGHT,
  SOLDIER_HITBOX_WIDTH,
  SOLDIER_HP,
  SOLDIER_SPEED,
  WORKER_DAMAGE,
  WORKER_FRAME_HEIGHT,
  WORKER_FRAME_WIDTH,
  WORKER_HITBOX_HEIGHT,
  WORKER_HITBOX_WIDTH,
  WORKER_HP,
  WORKER_JUMP_VELOCITY,
  WORKER_SPEED,
} from "./constants.js";

export const ROLE_CONFIG = {
  soldier: {
    hp: SOLDIER_HP,
    damage: SOLDIER_DAMAGE,
    moveSpeed: SOLDIER_SPEED,
    hitboxW: SOLDIER_HITBOX_WIDTH,
    hitboxH: SOLDIER_HITBOX_HEIGHT,
    frameW: SOLDIER_FRAME_WIDTH,
    frameH: SOLDIER_FRAME_HEIGHT,
    canFly: true,
    canJump: false,
    jumpVelocity: 0,
    canAttack: true,
    canCarry: false,
  },
  king: {
    hp: KING_HP,
    damage: KING_DAMAGE,
    moveSpeed: KING_SPEED,
    hitboxW: KING_HITBOX_WIDTH,
    hitboxH: KING_HITBOX_HEIGHT,
    frameW: KING_FRAME_WIDTH,
    frameH: KING_FRAME_HEIGHT,
    canFly: true,
    canJump: false,
    jumpVelocity: 0,
    canAttack: true,
    canCarry: true,
  },
  worker: {
    hp: WORKER_HP,
    damage: WORKER_DAMAGE,
    moveSpeed: WORKER_SPEED,
    hitboxW: WORKER_HITBOX_WIDTH,
    hitboxH: WORKER_HITBOX_HEIGHT,
    frameW: WORKER_FRAME_WIDTH,
    frameH: WORKER_FRAME_HEIGHT,
    canFly: false,
    canJump: true,
    jumpVelocity: WORKER_JUMP_VELOCITY,
    canAttack: false,
    canCarry: true,
  },
} as const;

export type RoleKey = keyof typeof ROLE_CONFIG;

const DEFAULT_ROLE: RoleKey = "soldier";

export function isRoleKey(value: string): value is RoleKey {
  return value === "soldier" || value === "king" || value === "worker";
}

// `PlayerSchema.role` crosses the network as a bare string (Colyseus schema
// can't carry the RoleKey union), so every reader needs to fall back to a
// default for a stale/malformed value. This is the one place that decision
// is made -- callers should never re-derive it with their own ?? "soldier".
export function decodeRole(value: string): RoleKey {
  return isRoleKey(value) ? value : DEFAULT_ROLE;
}
