import type Phaser from "phaser";
import { PLATE } from "./theme";

export function drawMenuBackdrop(scene: Phaser.Scene, title = false) {
  const { width, height } = scene.scale;
  scene.add.image(0, 0, "ui-poster").setOrigin(0).setScale(2);
  if (title) {
    scene.add.image(width / 2, 132, "ui-logo").setScale(2);
  } else {
    scene.add.rectangle(0, 0, width, height, PLATE.shadow, 0.84).setOrigin(0);
  }
}
