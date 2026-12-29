import Phaser from "phaser";
import { styleFor, type TextVariant } from "../typography";
import { type Component, type ComponentConfig, PhaserObject } from "./vendor";

export type UiTextConfig = ComponentConfig & {
  text: string;
  variant?: TextVariant;
  fontSize?: number;
  color?: string;
  backgroundColor?: string;
  paddingX?: number;
  paddingY?: number;
};

/** A PixUI component wrapping the game's web-font `Phaser.GameObjects.Text`. */
export class UiText extends PhaserObject<Phaser.GameObjects.Text> {
  constructor(parent: Component, cfg: UiTextConfig) {
    const {
      text,
      variant = "body",
      fontSize,
      color,
      backgroundColor,
      paddingX,
      paddingY,
      ...layout
    } = cfg;
    const style = styleFor(variant, color);
    if (fontSize !== undefined) style.fontSize = `${fontSize}px`;
    super(parent, (scene) => new Phaser.GameObjects.Text(scene, 0, 0, text, style), layout);
    if (backgroundColor) this.internal.setBackgroundColor(backgroundColor);
    if (paddingX !== undefined || paddingY !== undefined) {
      this.internal.setPadding(paddingX ?? 0, paddingY ?? 0);
    }
    this.node.setIntrinsicSize(() => ({
      width: this.internal.width,
      height: this.internal.height,
    }));
  }

  get text(): string {
    return this.internal.text;
  }

  set text(value: string) {
    if (this.internal.text === value) return;
    this.internal.setText(value);
    this.resolveLayout();
  }

  setColor(color: string): void {
    this.internal.setColor(color);
  }

  setAlpha(alpha: number): void {
    this.internal.setAlpha(alpha);
  }
}
