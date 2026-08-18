import Phaser from "phaser";
import {
  ANIM_KEYS,
  SOLDIER_ANIM_SHEETS,
} from "./characterAnims";

function createStripAnim(
  scene: Phaser.Scene,
  key: string,
  sheetKey: string,
  frameCount: number,
  frameRate: number,
  repeat: number,
) {
  scene.anims.create({
    key,
    frames: scene.anims.generateFrameNumbers(sheetKey, { start: 0, end: frameCount - 1 }),
    frameRate,
    repeat,
  });
}

type SoldierTeam = "soldier_blue" | "soldier_gold";

function createSoldierAnims(scene: Phaser.Scene, team: "blue" | "gold", prefix: SoldierTeam) {
  const sheets = SOLDIER_ANIM_SHEETS[team];
  createStripAnim(scene, ANIM_KEYS[`${prefix}_idle`],   sheets.idle.key,   sheets.idle.frames,   6,  -1);
  createStripAnim(scene, ANIM_KEYS[`${prefix}_walk`],   sheets.walk.key,   sheets.walk.frames,   12, -1);
  createStripAnim(scene, ANIM_KEYS[`${prefix}_air`],    sheets.air.key,    sheets.air.frames,    10, -1);
  createStripAnim(scene, ANIM_KEYS[`${prefix}_attack`], sheets.attack.key, sheets.attack.frames, 16, 0);
  createStripAnim(scene, ANIM_KEYS[`${prefix}_death`],  sheets.death.key,  sheets.death.frames,  10, 0);
}

export function loadCharacterAssets(scene: Phaser.Scene) {
  for (const team of Object.values(SOLDIER_ANIM_SHEETS)) {
    for (const sheet of Object.values(team)) {
      scene.load.spritesheet(sheet.key, sheet.path, {
        frameWidth: sheet.frameW,
        frameHeight: sheet.frameH,
      });
    }
  }
}

export function createCharacterAnimations(scene: Phaser.Scene) {
  createSoldierAnims(scene, "blue", "soldier_blue");
  createSoldierAnims(scene, "gold", "soldier_gold");
}
