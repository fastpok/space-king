import Phaser from "phaser";
import { styleFor, type TextVariant } from "../typography";

export class Label extends Phaser.GameObjects.Text {
  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    text: string,
    variant: TextVariant = "body",
    color?: string,
  ) {
    super(scene, x, y, text, styleFor(variant, color));
    this.setOrigin(0.5);
    scene.add.existing(this);
  }
}
