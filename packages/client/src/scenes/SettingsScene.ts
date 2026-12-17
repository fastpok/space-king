import Phaser from "phaser";
import { drawMenuBackdrop } from "../ui/menuBackdrop";
import { getSettings, setSetting, type GameSettings } from "../settings";
import { Button, Label, Panel, ToggleRow } from "../ui";

export class SettingsScene extends Phaser.Scene {
  constructor() {
    super("SettingsScene");
  }

  create() {
    // Re-entering this scene previously leaked every Label/ToggleRow/Button
    // from the last run -- same bug as GameScene's.
    this.children.removeAll(true);
    drawMenuBackdrop(this);

    const cx = this.scale.width / 2;

    new Label(this, cx, 124, "SETTINGS", "title");

    const settings = getSettings();

    const rows: { key: keyof GameSettings; label: string }[] = [
      { key: "showFps", label: "FPS Counter" },
      { key: "showServerGhost", label: "Server Ghost" },
      { key: "showHitboxes", label: "Hitboxes" },
      { key: "showAttackHitboxes", label: "Attack Hitboxes" },
    ];

    new Panel(this, cx, 330, 416, 268);
    const rowY = 252;
    const rowGap = 52;

    rows.forEach(({ key, label }, i) => {
      new ToggleRow(this, cx, rowY + i * rowGap, label, settings[key], (value) => {
        setSetting(key, value);

        if (key === "showFps") {
          if (value) {
            if (!this.scene.isActive("FpsScene")) this.scene.launch("FpsScene");
          } else {
            this.scene.stop("FpsScene");
          }
        }
      });
    });

    new Button(this, cx, 540, "BACK", {
      variant: "primary",
      onClick: () => this.scene.start("MenuScene"),
    });
  }
}
