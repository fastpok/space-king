import {
  DOCKS,
  FLOOR_TOP_Y,
  MAP_HEIGHT,
  MAP_WIDTH,
  TEAM_BASES,
  TILE_SIZE,
} from "@space-king/shared";
import type Phaser from "phaser";

export const RESOURCE_KEY = "resource-gem";

export function loadArena(scene: Phaser.Scene) {
  for (const name of ["shipyard", "girder", "base-blue", "base-gold", RESOURCE_KEY]) {
    if (!scene.textures.exists(name)) scene.load.image(name, `assets/decor/${name}.png`);
  }
}

export function drawSky(scene: Phaser.Scene, alpha = 1) {
  scene.add
    .image(0, 0, "shipyard")
    .setOrigin(0)
    .setDisplaySize(MAP_WIDTH, MAP_HEIGHT)
    .setDepth(-5)
    .setAlpha(alpha);
}

export function drawArena(scene: Phaser.Scene) {
  drawSky(scene);
  scene.add
    .rectangle(0, FLOOR_TOP_Y, MAP_WIDTH, MAP_HEIGHT - FLOOR_TOP_Y, 0x0a1127)
    .setOrigin(0)
    .setDepth(-2);
  scene.add.tileSprite(0, FLOOR_TOP_Y, MAP_WIDTH, 32, "girder").setOrigin(0).setDepth(-1);

  for (const team of ["blue", "gold"] as const) {
    for (const { col, row, w, h } of DOCKS[team]) {
      scene.add
        .image(col * TILE_SIZE, row * TILE_SIZE, "girder")
        .setOrigin(0)
        .setDisplaySize(w * TILE_SIZE, h * TILE_SIZE)
        .setDepth(-1);
    }
    scene.add
      .image(TEAM_BASES[team].markerX, FLOOR_TOP_Y, `base-${team}`)
      .setOrigin(0.5, 1)
      .setDepth(-1);
  }
}
