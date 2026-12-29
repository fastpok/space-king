import type Phaser from "phaser";
import { COLORS, FONT_FAMILY, FONT_SIZES } from "./theme";

export type TextVariant = "title" | "heading" | "body" | "button" | "caption";

const VARIANT_STYLE: Record<TextVariant, { size: number; color: string; bold: boolean }> = {
  title: { size: FONT_SIZES.title, color: COLORS.gold, bold: true },
  heading: { size: FONT_SIZES.heading, color: COLORS.gold, bold: true },
  body: { size: FONT_SIZES.body, color: COLORS.text, bold: false },
  button: { size: FONT_SIZES.button, color: COLORS.text, bold: true },
  caption: { size: FONT_SIZES.body, color: COLORS.dim, bold: false },
};

export function ensureFontsLoaded(): Promise<void> {
  return (
    document as Document & {
      fonts: FontFaceSet;
    }
  ).fonts
    .load(`16px ${FONT_FAMILY}`)
    .then(() => undefined);
}

export function styleFor(
  variant: TextVariant,
  color?: string,
): Phaser.Types.GameObjects.Text.TextStyle {
  const base = VARIANT_STYLE[variant];
  return {
    fontFamily: FONT_FAMILY,
    fontSize: `${base.size}px`,
    color: color ?? base.color,
    fontStyle: base.bold ? "bold" : "",
  };
}
