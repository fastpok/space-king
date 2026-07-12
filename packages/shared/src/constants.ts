export const TICK_RATE = 1 / 60;
export const SNAPSHOT_RATE = 50;

export const GRAVITY = 1200;
export const JUMP_VELOCITY = -850;

export const KING_HP = 10;
export const KING_DAMAGE = 1;
export const KING_SPEED = 200;
export const KING_HITBOX_WIDTH = 32;
export const KING_HITBOX_HEIGHT = 64;

export const SOLDIER_HP = 3;
export const SOLDIER_DAMAGE = 1;
export const SOLDIER_SPEED = 300;
export const SOLDIER_HITBOX_WIDTH = 24;
export const SOLDIER_HITBOX_HEIGHT = 48;

export const KING_FRAME_WIDTH = 96;
export const KING_FRAME_HEIGHT = 96;
export const SOLDIER_FRAME_WIDTH = 64;
export const SOLDIER_FRAME_HEIGHT = 64;

export const WIN_SCORE = 5;
export const ATTACK_RANGE = 32;
export const ATTACK_COOLDOWN = 500;
export const RESPAWN_TIME = 3000;
export const COUNTDOWN_DURATION = 5;

export const ATTACK_KEYS = ["j", "о"];

export const MAP_WIDTH = 1184;
export const MAP_HEIGHT = 800;
export const TILE_SIZE = 32;

export const ANIM_FRAMES_PER_ROW = 4;

export enum AnimRow {
  Idle = 0,
  Walk = 1,
  Jump = 2,
  Fall = 3,
  Attack = 4,
}
