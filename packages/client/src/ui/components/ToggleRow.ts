import Phaser from "phaser";
import { COLORS } from "../theme";
import { styleFor } from "../typography";

export class ToggleRow extends Phaser.GameObjects.Container {
  private checkText: Phaser.GameObjects.Text;
  private labelText: Phaser.GameObjects.Text;
  private value: boolean;
  private onToggle?: (value: boolean) => void;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    label: string,
    initial: boolean,
    onToggle?: (value: boolean) => void,
  ) {
    super(scene, x, y);

    this.value = initial;
    this.onToggle = onToggle;

    const width = 220;
    const height = 28;

    this.checkText = scene.add
      .text(-width / 2 + 8, 0, this.format(initial), styleFor("body", this.checkColor(initial)))
      .setOrigin(0, 0.5);
    this.labelText = scene.add
      .text(-width / 2 + 40, 0, label, styleFor("body", COLORS.text))
      .setOrigin(0, 0.5);

    const hit = scene.add.zone(0, 0, width, height);
    hit.setInteractive({ useHandCursor: true });
    hit.on("pointerover", () => this.highlight(true));
    hit.on("pointerout", () => this.highlight(false));
    hit.on("pointerdown", () => this.toggle());

    this.add([this.checkText, this.labelText, hit]);
    this.setSize(width, height);
    scene.add.existing(this);
  }

  private toggle() {
    this.value = !this.value;
    this.checkText.setText(this.format(this.value));
    this.checkText.setColor(this.checkColor(this.value));
    this.onToggle?.(this.value);
  }

  private highlight(on: boolean) {
    this.labelText.setColor(on ? COLORS.gold : COLORS.text);
    if (!this.value) {
      this.checkText.setColor(on ? COLORS.text : COLORS.dim);
    }
  }

  private checkColor(on: boolean): string {
    return on ? COLORS.primary : COLORS.dim;
  }

  private format(on: boolean): string {
    return on ? "[X]" : "[ ]";
  }
}
