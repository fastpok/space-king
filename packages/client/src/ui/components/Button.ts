import Phaser from "phaser";
import { BUTTON_SIZE, COLORS, NINE_SLICE } from "../theme";
import { styleFor } from "../typography";

export type ButtonVariant = "primary" | "secondary" | "danger";

const VARIANT_COLORS: Record<ButtonVariant, { base: string; hover: string }> = {
  primary: { base: COLORS.primary, hover: COLORS.primaryHover },
  secondary: { base: COLORS.secondary, hover: COLORS.secondaryHover },
  danger: { base: COLORS.danger, hover: COLORS.dangerHover },
};

interface ButtonOptions {
  variant?: ButtonVariant;
  width?: number;
  onClick?: () => void;
}

export class Button extends Phaser.GameObjects.Container {
  private bg: Phaser.GameObjects.NineSlice;
  private label: Phaser.GameObjects.Text;
  private hit: Phaser.GameObjects.Zone;
  private disabled = false;
  private baseColor: string;
  private hoverColor: string;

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
    const inset = NINE_SLICE.button;
    const colors = VARIANT_COLORS[options.variant ?? "primary"];
    this.baseColor = colors.base;
    this.hoverColor = colors.hover;

    this.bg = scene.add.nineslice(
      0, 0, "ui-button", undefined, width, height,
      inset, inset, inset, inset,
    );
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
    if (!this.disabled) this.label.setColor(color);
    return this;
  }

  setEnabled(enabled: boolean): this {
    this.disabled = !enabled;
    if (enabled) {
      this.hit.setInteractive({ useHandCursor: true });
      this.applyState("normal");
      this.setAlpha(1);
    } else {
      this.hit.disableInteractive();
      this.applyState("normal");
      this.label.setColor(COLORS.dim);
      this.setAlpha(0.6);
    }
    return this;
  }

  private applyState(state: "normal" | "hover" | "pressed") {
    if (this.disabled) return;
    if (state === "normal") {
      this.bg.setTexture("ui-button");
      this.label.setColor(this.baseColor);
      this.label.setY(0);
    } else {
      this.bg.setTexture("ui-button-hover");
      this.label.setColor(this.hoverColor);
      this.label.setY(state === "pressed" ? 1 : 0);
    }
  }
}
