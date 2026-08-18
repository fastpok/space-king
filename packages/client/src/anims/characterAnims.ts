import { SOLDIER_FRAME_WIDTH, SOLDIER_FRAME_HEIGHT } from "@slayer-king/shared";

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
} as const;

// Soldiers use one horizontal filmstrip per animation (PixelLab-generated, east-facing,
// flipped via sprite.setFlipX for west movement), SOLDIER_FRAME_* sized frames.
type SoldierTeam = "blue" | "gold";

function soldierSheet(team: SoldierTeam, anim: string, frames: number) {
  return {
    key: `soldier-${team}-${anim}`,
    path: `/assets/sprites/soldier-${team}/${anim}.png`,
    frameW: SOLDIER_FRAME_WIDTH,
    frameH: SOLDIER_FRAME_HEIGHT,
    frames,
  };
}

export const SOLDIER_ANIM_SHEETS = {
  blue: {
    idle: soldierSheet("blue", "idle", 4),
    walk: soldierSheet("blue", "walk", 6),
    air: soldierSheet("blue", "air", 8),
    attack: soldierSheet("blue", "attack", 5),
    death: soldierSheet("blue", "death", 7),
  },
  gold: {
    idle: soldierSheet("gold", "idle", 4),
    walk: soldierSheet("gold", "walk", 6),
    air: soldierSheet("gold", "air", 8),
    attack: soldierSheet("gold", "attack", 5),
    death: soldierSheet("gold", "death", 7),
  },
} as const;
