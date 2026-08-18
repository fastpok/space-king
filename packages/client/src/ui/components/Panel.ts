import Phaser from "phaser";
import { NINE_SLICE } from "../theme";

export class Panel extends Phaser.GameObjects.Container {
  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    width: number,
    height: number,
  ) {
    super(scene, x, y);

    const inset = NINE_SLICE.panel;
    const bg = scene.add.nineslice(
      0, 0, "ui-panel", undefined, width, height,
      inset, inset, inset, inset,
    );

    this.add(bg);
    this.setSize(width, height);
    scene.add.existing(this);
  }
}
