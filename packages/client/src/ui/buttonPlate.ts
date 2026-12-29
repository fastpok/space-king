import type Phaser from "phaser";
import { PLATE } from "./theme";

export type PlateSurface = "panel" | "selected" | "normal" | "hover" | "pressed";

export function drawPlate(
  g: Phaser.GameObjects.Graphics,
  width: number,
  height: number,
  state: PlateSurface,
) {
  const active = state === "selected" || state === "hover" || state === "pressed";
  const w = width / 2;
  const h = height / 2;
  g.clear();

  // Keep the bevels on the same 2x grid as the poster.
  function layer(pad: number, color: number, offset = 0) {
    const x = w - pad;
    const y = h - pad;
    const cut = pad === 0 ? 12 : 8;
    g.fillStyle(color).fillRect(-x + cut, offset - y, (x - cut) * 2, y * 2);
    for (let i = 0; i < cut; i += 2) {
      const inset = cut - i;
      for (const left of [-x + i, x - i - 2]) {
        g.fillRect(left, offset - y + inset, 2, (y - inset) * 2);
      }
    }
  }

  layer(0, PLATE.shadow, 4);
  layer(0, PLATE.shadow);
  layer(2, active ? PLATE.gold : PLATE.steel);
  layer(4, PLATE.shadow);
  const face = {
    selected: PLATE.crimson,
    panel: PLATE.panel,
    normal: PLATE.button,
    hover: 0xc62e1f,
    pressed: PLATE.pressed,
  };
  layer(6, face[state]);
  g.fillStyle(active ? PLATE.shine : PLATE.edge).fillRect(14 - w, 2 - h, width - 28, 2);
  if (active) {
    g.fillStyle(0x560e19, 0.42).fillRect(16 - w, 0, width - 32, h - 6);
    g.fillStyle(PLATE.gold).fillRect(16 - w, h - 6, width - 32, 2);
  }
  if (state === "panel") {
    g.fillStyle(PLATE.gold).fillRect(18 - w, 2 - h, 60, 4);
    g.fillStyle(PLATE.steel).fillRect(82 - w, 2 - h, 12, 4);
  } else {
    g.fillStyle(active ? PLATE.highlight : PLATE.steel).fillRect(16 - w, 6 - h, width - 32, 2);
  }
  if (active && height >= 72) {
    for (const side of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        g.fillStyle(PLATE.shine).fillRect(side * (w - 28 - i * 4) - 2, i * 2 - 10, 4, 20 - i * 4);
      }
    }
  }
}
