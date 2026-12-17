import Phaser from "phaser";
import { drawButtonPlate } from "../buttonPlate";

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
    drawButtonPlate(bg, width, height, false);
    this.add(bg);
    this.setSize(width, height);
    scene.add.existing(this);
  }
}
