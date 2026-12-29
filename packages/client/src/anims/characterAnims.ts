import {
  KING_ATTACK_FRAME_HEIGHT,
  KING_FRAME_HEIGHT,
  KING_FRAME_WIDTH,
  SOLDIER_ATTACK_FRAME_HEIGHT,
  SOLDIER_FRAME_HEIGHT,
  SOLDIER_FRAME_WIDTH,
  WORKER_FRAME_HEIGHT,
  WORKER_FRAME_WIDTH,
} from "@space-king/shared";

// Each clip has a right-facing PNG strip. Phaser flips it for west movement.
type Clip = "idle" | "walk" | "air" | "attack" | "death";
type Team = "blue" | "gold";
type Role = "soldier" | "king" | "worker";

export function animationKey(role: string, team: string, clip: Clip) {
  return `${role}_${team}_${clip}`;
}

function roleSheet(
  role: Role,
  team: Team,
  anim: Clip,
  frames: number,
  frameW: number,
  frameH: number,
) {
  return {
    anim,
    animationKey: animationKey(role, team, anim),
    key: `${role}-${team}-${anim}`,
    path: `/assets/sprites/${role}-${team}/${anim}.png`,
    frameW,
    frameH,
    frames,
  };
}

function sheets(role: Role, team: Team, width: number, height: number, attackHeight?: number) {
  const strip = (anim: Clip, count: number, h = height) =>
    roleSheet(role, team, anim, count, width, h);
  return {
    idle: strip("idle", 1),
    walk: strip("walk", 4),
    air: strip("air", role === "worker" ? 3 : 2),
    ...(attackHeight ? { attack: strip("attack", 4, attackHeight) } : {}),
    death: strip("death", role === "worker" ? 3 : 2),
  };
}

function bothTeams(role: Role, width: number, height: number, attackHeight?: number) {
  return {
    blue: sheets(role, "blue", width, height, attackHeight),
    gold: sheets(role, "gold", width, height, attackHeight),
  };
}

export const SOLDIER_ANIM_SHEETS = bothTeams(
  "soldier",
  SOLDIER_FRAME_WIDTH,
  SOLDIER_FRAME_HEIGHT,
  SOLDIER_ATTACK_FRAME_HEIGHT,
);
export const KING_ANIM_SHEETS = bothTeams(
  "king",
  KING_FRAME_WIDTH,
  KING_FRAME_HEIGHT,
  KING_ATTACK_FRAME_HEIGHT,
);
export const WORKER_ANIM_SHEETS = bothTeams("worker", WORKER_FRAME_WIDTH, WORKER_FRAME_HEIGHT);

export const CHARACTER_SHEETS = [KING_ANIM_SHEETS, SOLDIER_ANIM_SHEETS, WORKER_ANIM_SHEETS].flatMap(
  (role) => Object.values(role).flatMap((team) => Object.values(team)),
);
