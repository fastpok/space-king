import type Phaser from "phaser";
import { isTouchDevice } from "../input/device";
import { Button, COLORS, Label } from "./index";
import { PLATE } from "./theme";

export function drawMenuBackdrop(scene: Phaser.Scene, title = false) {
  const { width, height } = scene.scale;
  scene.add.image(0, 0, "ui-poster").setOrigin(0).setScale(2);
  if (title) {
    scene.add.image(width / 2, 158, "ui-logo").setScale(2);
  } else {
    scene.add.rectangle(0, 0, width, height, PLATE.shadow, 0.78).setOrigin(0);
  }
}

export function menuFrame(
  scene: Phaser.Scene,
  title: string,
  back: () => void = () => scene.scene.start("MenuScene"),
  options: { backButton?: boolean } = {},
) {
  drawMenuBackdrop(scene);
  scene.add.image(1080, 70, "ui-logo").setScale(0.75);
  const heading = new Label(scene, 64, 68, title, "title").setOrigin(0, 0.5);
  scene.add.rectangle(640, 120, 1152, 2, PLATE.steel);
  scene.add.rectangle(144, 120, 160, 4, PLATE.gold);
  if (options.backButton !== false) {
    const touch = isTouchDevice();
    new Button(scene, 156, 656, "<  BACK", {
      width: 184,
      ...(touch ? { height: 72, large: true } : {}),
      variant: "secondary",
      onClick: back,
    });
  }
  scene.input.keyboard?.once("keydown-ESC", back);
  return heading;
}

export function section(scene: Phaser.Scene, x: number, y: number, text: string) {
  return new Label(scene, x, y, text, "heading", COLORS.gold).setOrigin(0, 0.5);
}

export function row(scene: Phaser.Scene, x: number, y: number, width: number) {
  scene.add.rectangle(x, y, width, 2, PLATE.steel);
}
