import type Phaser from "phaser";

export function drawButtonPlate(panel: Phaser.GameObjects.Graphics, width: number, height: number, active: boolean) {
  const halfW = width / 2;
  const halfH = height / 2;
  panel.clear();
  // Cut corners and inset highlights on a two-pixel grid.
  const plate = (pad: number, color: number) => {
    const w = halfW - pad;
    const h = halfH - pad;
    panel.fillStyle(color).fillRect(-w + 8, -h, w * 2 - 16, h * 2)
      .fillRect(-w, -h + 8, w * 2, h * 2 - 16)
      .fillRect(-w + 4, -h + 4, w * 2 - 8, h * 2 - 8);
  };
  const step = height >= 60 ? 4 : 2;
  plate(0, 0x080b20);
  plate(step, active ? 0xffb52a : 0x6072a2);
  plate(2 * step, active ? 0xffda58 : 0x182143);
  panel.fillStyle(active ? 0xfff1ae : 0x879bcc)
    .fillRect(-halfW + 16, -halfH + step * 2, width - 32, step);
}
