import Phaser from "phaser";
import { DASH_DURATION_MS } from "@slayer-king/shared";
import {
  ANIM_KEYS,
  SOLDIER_ANIM_SHEETS,
  KING_ANIM_SHEETS,
  WORKER_ANIM_SHEETS,
} from "./characterAnims";

function createStripAnim(
  scene: Phaser.Scene,
  key: string,
  sheetKey: string,
  frameCount: number,
  frameRate: number,
  repeat: number,
) {
  // scene.anims is the game-wide AnimationManager, not per-scene -- BootScene
  // re-runs createCharacterAnimations every time it's re-entered (e.g.
  // Menu -> Play -> Menu -> Play), so without this guard every key already
  // exists on the second pass and Phaser logs a warning for each one.
  if (scene.anims.exists(key)) return;

  scene.anims.create({
    key,
    frames: scene.anims.generateFrameNumbers(sheetKey, { start: 0, end: frameCount - 1 }),
    frameRate,
    repeat,
  });
}

type Team = "blue" | "gold";
type RolePrefix = "soldier_blue" | "soldier_gold" | "king_blue" | "king_gold" | "worker_blue" | "worker_gold";

const ROLE_ANIM_SHEETS = {
  soldier: SOLDIER_ANIM_SHEETS,
  king: KING_ANIM_SHEETS,
  worker: WORKER_ANIM_SHEETS,
} as const;

function createRoleAnims(scene: Phaser.Scene, role: "soldier" | "king" | "worker", team: Team, prefix: RolePrefix) {
  const sheets = ROLE_ANIM_SHEETS[role][team];
  createStripAnim(scene, ANIM_KEYS[`${prefix}_idle`],   sheets.idle.key,   sheets.idle.frames,   6,  -1);
  createStripAnim(scene, ANIM_KEYS[`${prefix}_walk`],   sheets.walk.key,   sheets.walk.frames,   12, -1);
  createStripAnim(scene, ANIM_KEYS[`${prefix}_air`],    sheets.air.key,    sheets.air.frames,    10, -1);
  // Frame count varies by role (PixelLab's pro-mode animation frame count is
  // fixed by character size), so the frame rate is derived from it to keep
  // the attack anim's real-time duration matching DASH_DURATION_MS -- the
  // actual physics window the dash-attack lasts -- instead of a flat rate
  // that would run Soldier's 16-frame swing for a full second.
  const attackFrameRate = Math.round(sheets.attack.frames / (DASH_DURATION_MS / 1000));
  createStripAnim(scene, ANIM_KEYS[`${prefix}_attack`], sheets.attack.key, sheets.attack.frames, attackFrameRate, 0);
  createStripAnim(scene, ANIM_KEYS[`${prefix}_death`],  sheets.death.key,  sheets.death.frames,  10, 0);
}

export function loadCharacterAssets(scene: Phaser.Scene) {
  for (const roleSheets of Object.values(ROLE_ANIM_SHEETS)) {
    for (const team of Object.values(roleSheets)) {
      for (const sheet of Object.values(team)) {
        scene.load.spritesheet(sheet.key, sheet.path, {
          frameWidth: sheet.frameW,
          frameHeight: sheet.frameH,
        });
      }
    }
  }
}

export function createCharacterAnimations(scene: Phaser.Scene) {
  createRoleAnims(scene, "soldier", "blue", "soldier_blue");
  createRoleAnims(scene, "soldier", "gold", "soldier_gold");
  createRoleAnims(scene, "king", "blue", "king_blue");
  createRoleAnims(scene, "king", "gold", "king_gold");
  createRoleAnims(scene, "worker", "blue", "worker_blue");
  createRoleAnims(scene, "worker", "gold", "worker_gold");
}
