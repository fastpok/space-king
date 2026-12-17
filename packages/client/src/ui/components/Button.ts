import Phaser from "phaser";
import { drawButtonPlate } from "../buttonPlate";
import { BUTTON_SIZE, COLORS } from "../theme";
import { styleFor } from "../typography";

export type ButtonVariant = "primary" | "secondary" | "danger";

const VARIANT_COLORS: Record<ButtonVariant, string> = {
  primary: COLORS.primary,
  secondary: COLORS.secondary,
  danger: COLORS.danger,
};

interface ButtonOptions {
  variant?: ButtonVariant;
  width?: number;
  onClick?: () => void;
}

export class Button extends Phaser.GameObjects.Container {
  private bg: Phaser.GameObjects.Graphics;
  private label: Phaser.GameObjects.Text;
  private hit: Phaser.GameObjects.Zone;
  private disabled = false;
  private buttonState: "normal" | "hover" | "pressed" = "normal";
  private baseColor: string;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    text: string,
    options: ButtonOptions = {},
  ) {
    super(scene, x, y);

    const width = options.width ?? BUTTON_SIZE.width;
    const height = BUTTON_SIZE.height;
    this.baseColor = VARIANT_COLORS[options.variant ?? "primary"];

    this.bg = scene.add.graphics();
    drawButtonPlate(this.bg, width, height, false);
    this.label = scene.add
      .text(0, 0, text, styleFor("button", this.baseColor))
      .setOrigin(0.5);
    this.hit = scene.add.zone(0, 0, width, height);
    this.hit.setInteractive({ useHandCursor: true });

    this.hit.on("pointerover", () => this.applyState("hover"));
    this.hit.on("pointerout", () => this.applyState("normal"));
    this.hit.on("pointerdown", () => this.applyState("pressed"));
    this.hit.on("pointerup", () => {
      if (this.disabled) return;
      this.applyState("hover");
      options.onClick?.();
    });

    this.add([this.bg, this.label, this.hit]);
    this.setSize(width, height);
    scene.add.existing(this);
  }

  setLabel(text: string): this {
    this.label.setText(text);
    return this;
  }

  setColor(color: string): this {
    this.baseColor = color;
    if (!this.disabled && this.buttonState === "normal") this.label.setColor(color);
    return this;
  }

  setEnabled(enabled: boolean): this {
    if (this.disabled === !enabled) return this;
    this.disabled = !enabled;
    this.applyState("normal");
    if (enabled) {
      this.hit.setInteractive({ useHandCursor: true });
      this.setAlpha(1);
    } else {
      this.hit.disableInteractive();
      this.label.setColor(COLORS.dim);
      this.setAlpha(0.6);
    }
    return this;
  }

  private applyState(state: "normal" | "hover" | "pressed") {
    if (this.disabled && state !== "normal") return;
    this.buttonState = state;
    if (state === "normal") {
      drawButtonPlate(this.bg, this.width, this.height, false);
      this.label.setColor(this.baseColor);
      this.label.setY(0);
    } else {
      drawButtonPlate(this.bg, this.width, this.height, true);
      this.label.setColor("#211533");
      this.label.setY(state === "pressed" ? 1 : 0);
    }
  }
}
