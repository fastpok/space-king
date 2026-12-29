import Phaser from "phaser";
import { drawPlate } from "../buttonPlate";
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
  height?: number;
  large?: boolean;
  selected?: boolean;
  onFocus?: () => void;
  onClick?: () => void;
}

export class Button extends Phaser.GameObjects.Container {
  private bg: Phaser.GameObjects.Graphics;
  private label: Phaser.GameObjects.Text;
  private hit: Phaser.GameObjects.Zone;
  private selected = false;
  private disabled = false;
  private buttonState: "normal" | "hover" | "pressed" = "normal";
  private readonly baseColor: string;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    text: string,
    options: ButtonOptions = {},
  ) {
    super(scene, x, y);

    const width = options.width ?? BUTTON_SIZE.width;
    const height = options.height ?? BUTTON_SIZE.height;
    this.baseColor = VARIANT_COLORS[options.variant ?? "primary"];

    this.bg = scene.add.graphics();
    drawPlate(this.bg, width, height, "normal");
    this.label = scene.add
      .text(
        0,
        0,
        text,
        styleFor(height >= 80 ? "title" : options.large ? "heading" : "button", this.baseColor),
      )
      .setOrigin(0.5);
    this.hit = scene.add.zone(0, 0, width, height);
    this.hit.setInteractive({ useHandCursor: true });

    this.hit.on("pointerover", options.onFocus ?? (() => this.setFocused(true)));
    this.hit.on("pointerout", () => {
      // Keyboard navigation may already have moved focus to another button.
      if (!options.onFocus) this.setFocused(false);
      else if (this.buttonState === "pressed") this.setFocused(true);
    });
    this.hit.on("pointerdown", () => this.applyState("pressed"));
    this.hit.on("pointerup", () => {
      if (this.disabled) return;
      this.applyState("hover");
      options.onClick?.();
    });

    this.add([this.bg, this.label, this.hit]);
    this.setSize(width, height);
    scene.add.existing(this);
    this.setName(text);
    this.setSelected(options.selected ?? false);
  }

  setLabel(text: string): this {
    this.label.setText(text);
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

  setSelected(selected: boolean) {
    if (this.selected === selected) return this;
    this.selected = selected;
    this.applyState(this.buttonState);
    return this;
  }

  setFocused(focused: boolean) {
    this.applyState(focused ? "hover" : "normal");
  }

  private applyState(state: "normal" | "hover" | "pressed") {
    if (this.disabled && state !== "normal") return;
    this.buttonState = state;
    const face = this.selected && state === "normal" ? "selected" : state;
    drawPlate(this.bg, this.width, this.height, face);
    this.label.setColor(
      this.disabled ? COLORS.dim : face === "normal" ? this.baseColor : COLORS.text,
    );
    this.label.setY(state === "pressed" ? 2 : 0);
  }
}
