import Phaser from "phaser";
import { styleFor } from "../typography";

interface RoomListItemOptions {
  color: string;
  hoverColor: string;
  onJoin?: () => void;
}

export class RoomListItem extends Phaser.GameObjects.Container {
  private label: Phaser.GameObjects.Text;
  private color: string;
  private hoverColor: string;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    text: string,
    options: RoomListItemOptions,
  ) {
    super(scene, x, y);

    this.color = options.color;
    this.hoverColor = options.hoverColor;
    this.label = scene.add
      .text(0, 0, text, styleFor("body", options.color))
      .setOrigin(0.5);

    if (options.onJoin) {
      const hit = scene.add.zone(0, 0, 360, 18);
      hit.setInteractive({ useHandCursor: true });
      hit.on("pointerover", () => this.label.setColor(this.hoverColor));
      hit.on("pointerout", () => this.label.setColor(this.color));
      hit.on("pointerdown", () => options.onJoin?.());
      this.add(hit);
    }

    this.add(this.label);
    scene.add.existing(this);
  }

  setText(text: string): this {
    this.label.setText(text);
    return this;
  }

  setColor(color: string): this {
    this.color = color;
    this.label.setColor(color);
    return this;
  }
}
