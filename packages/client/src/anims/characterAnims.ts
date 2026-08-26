import {
  SOLDIER_FRAME_WIDTH,
  SOLDIER_FRAME_HEIGHT,
  SOLDIER_ATTACK_FRAME_HEIGHT,
  KING_FRAME_WIDTH,
  KING_FRAME_HEIGHT,
  KING_ATTACK_FRAME_HEIGHT,
  WORKER_FRAME_WIDTH,
  WORKER_FRAME_HEIGHT,
} from "@slayer-king/shared";

export const ANIM_KEYS = {
  soldier_blue_idle: "soldier_blue_idle",
  soldier_blue_walk: "soldier_blue_walk",
  soldier_blue_air: "soldier_blue_air",
  soldier_blue_attack: "soldier_blue_attack",
  soldier_blue_death: "soldier_blue_death",

  soldier_gold_idle: "soldier_gold_idle",
  soldier_gold_walk: "soldier_gold_walk",
  soldier_gold_air: "soldier_gold_air",
  soldier_gold_attack: "soldier_gold_attack",
  soldier_gold_death: "soldier_gold_death",

  king_blue_idle: "king_blue_idle",
  king_blue_walk: "king_blue_walk",
  king_blue_air: "king_blue_air",
  king_blue_attack: "king_blue_attack",
  king_blue_death: "king_blue_death",

  king_gold_idle: "king_gold_idle",
  king_gold_walk: "king_gold_walk",
  king_gold_air: "king_gold_air",
  king_gold_attack: "king_gold_attack",
  king_gold_death: "king_gold_death",

  worker_blue_idle: "worker_blue_idle",
  worker_blue_walk: "worker_blue_walk",
  worker_blue_air: "worker_blue_air",
  worker_blue_attack: "worker_blue_attack",
  worker_blue_death: "worker_blue_death",

  worker_gold_idle: "worker_gold_idle",
  worker_gold_walk: "worker_gold_walk",
  worker_gold_air: "worker_gold_air",
  worker_gold_attack: "worker_gold_attack",
  worker_gold_death: "worker_gold_death",
} as const;

// All roles use one horizontal filmstrip per animation (PixelLab-generated,
// east-facing, flipped via sprite.setFlipX for west movement). "attack" is the
// downward dash-dive pose, not a sideways swing -- Worker can't attack, so its
// "attack" sheet just reuses "idle" (never actually played, kept only so the
// per-role animation shape stays uniform across King/Soldier/Worker).
type Team = "blue" | "gold";
type Role = "soldier" | "king" | "worker";

function roleSheet(role: Role, team: Team, anim: string, frames: number, frameW: number, frameH: number) {
  return {
    key: `${role}-${team}-${anim}`,
    path: `/assets/sprites/${role}-${team}/${anim}.png`,
    frameW,
    frameH,
    frames,
  };
}

function soldierSheet(team: Team, anim: string, frames: number, frameH: number = SOLDIER_FRAME_HEIGHT) {
  return roleSheet("soldier", team, anim, frames, SOLDIER_FRAME_WIDTH, frameH);
}

function kingSheet(team: Team, anim: string, frames: number, frameH: number = KING_FRAME_HEIGHT) {
  return roleSheet("king", team, anim, frames, KING_FRAME_WIDTH, frameH);
}

function workerSheet(team: Team, anim: string, frames: number) {
  return roleSheet("worker", team, anim, frames, WORKER_FRAME_WIDTH, WORKER_FRAME_HEIGHT);
}

export const SOLDIER_ANIM_SHEETS = {
  blue: {
    idle: soldierSheet("blue", "idle", 4),
    walk: soldierSheet("blue", "walk", 6),
    air: soldierSheet("blue", "air", 8),
    attack: soldierSheet("blue", "attack", 4, SOLDIER_ATTACK_FRAME_HEIGHT),
    death: soldierSheet("blue", "death", 7),
  },
  gold: {
    idle: soldierSheet("gold", "idle", 4),
    walk: soldierSheet("gold", "walk", 6),
    air: soldierSheet("gold", "air", 8),
    attack: soldierSheet("gold", "attack", 4, SOLDIER_ATTACK_FRAME_HEIGHT),
    death: soldierSheet("gold", "death", 7),
  },
} as const;

export const KING_ANIM_SHEETS = {
  blue: {
    idle: kingSheet("blue", "idle", 4),
    walk: kingSheet("blue", "walk", 6),
    air: kingSheet("blue", "air", 8),
    attack: kingSheet("blue", "attack", 4, KING_ATTACK_FRAME_HEIGHT),
    death: kingSheet("blue", "death", 7),
  },
  gold: {
    idle: kingSheet("gold", "idle", 4),
    walk: kingSheet("gold", "walk", 6),
    air: kingSheet("gold", "air", 8),
    attack: kingSheet("gold", "attack", 4, KING_ATTACK_FRAME_HEIGHT),
    death: kingSheet("gold", "death", 7),
  },
} as const;

const workerBlueIdle = workerSheet("blue", "idle", 4);
const workerGoldIdle = workerSheet("gold", "idle", 4);

export const WORKER_ANIM_SHEETS = {
  blue: {
    idle: workerBlueIdle,
    walk: workerSheet("blue", "walk", 6),
    air: workerSheet("blue", "air", 6),
    attack: workerBlueIdle,
    death: workerSheet("blue", "death", 7),
  },
  gold: {
    idle: workerGoldIdle,
    walk: workerSheet("gold", "walk", 6),
    air: workerSheet("gold", "air", 6),
    attack: workerGoldIdle,
    death: workerSheet("gold", "death", 7),
  },
} as const;
