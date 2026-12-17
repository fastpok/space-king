import Phaser from "phaser";
import { drawPlate } from "../buttonPlate";

export class Panel extends Phaser.GameObjects.Container {
  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    width: number,
    height: number,
  ) {
    super(scene, x, y);

    const bg = scene.add.graphics();
    drawPlate(bg, width, height, "panel");
    this.add(bg);
    this.setSize(width, height);
    scene.add.existing(this);
  }
}
