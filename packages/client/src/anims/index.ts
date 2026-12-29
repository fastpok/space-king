import { DASH_DURATION_MS } from "@space-king/shared";
import type Phaser from "phaser";
import { CHARACTER_SHEETS } from "./characterAnims";

export function loadCharacterAssets(scene: Phaser.Scene) {
  for (const { key, path, frameW, frameH } of CHARACTER_SHEETS) {
    if (scene.textures.exists(key)) continue;
    scene.load.spritesheet(key, path, { frameWidth: frameW, frameHeight: frameH });
  }
}

const rates = { idle: 6, walk: 12, air: 10, death: 7 };

export function createCharacterAnimations(scene: Phaser.Scene) {
  for (const { key, animationKey, anim, frames } of CHARACTER_SHEETS) {
    // The animation manager survives re-entering the lobby.
    if (scene.anims.exists(animationKey)) continue;
    scene.anims.create({
      key: animationKey,
      frames: scene.anims.generateFrameNumbers(key, { start: 0, end: frames - 1 }),
      frameRate: anim === "attack" ? (frames * 1000) / DASH_DURATION_MS : rates[anim],
      repeat: anim === "attack" || anim === "death" ? 0 : -1,
    });
  }
}
