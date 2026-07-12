import Phaser from "phaser";
import { getSettings } from "../settings";

export class FpsScene extends Phaser.Scene {
  private fpsText!: Phaser.GameObjects.Text;

  constructor() {
    super("FpsScene");
  }

  create() {
    this.fpsText = this.add.text(4, 4, "FPS: --", {
      fontSize: "12px",
      color: "#00ff00",
      fontFamily: "monospace",
      backgroundColor: "#00000088",
      padding: { x: 4, y: 2 },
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

    const color = fps >= 55 ? "#00ff00" : fps >= 30 ? "#ffcc00" : "#ff4444";
    this.fpsText.setColor(color);
  }
}
