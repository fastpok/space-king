import Phaser from "phaser";
import { getSettings } from "../settings";
import { COLORS, FONT_FAMILY } from "../ui";

export class FpsScene extends Phaser.Scene {
  private fpsText!: Phaser.GameObjects.Text;

  constructor() {
    super("FpsScene");
  }

  create() {
    // Toggling the FPS setting off/on stops+relaunches this scene, which
    // previously leaked the old text object -- same bug as GameScene's.
    this.children.removeAll(true);

    this.fpsText = this.add.text(4, 4, "FPS: --", {
      fontSize: "16px",
      color: COLORS.primary,
      fontFamily: FONT_FAMILY,
      backgroundColor: "#00000088",
      padding: { x: 6, y: 4 },
    });
    this.fpsText.setDepth(1000);
    this.fpsText.setVisible(getSettings().showFps);
  }

  update() {
    if (!getSettings().showFps) {
      this.fpsText.setVisible(false);
      return;
    }
    this.fpsText.setVisible(true);

    const fps = Math.round(this.game.loop.actualFps);
    this.fpsText.setText(`FPS: ${fps}`);

    const color = fps >= 55 ? COLORS.primary : fps >= 30 ? COLORS.warning : COLORS.danger;
    this.fpsText.setColor(color);
  }
}
