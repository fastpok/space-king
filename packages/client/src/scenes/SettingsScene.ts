import Phaser from "phaser";
import { getSettings, setSetting, type GameSettings } from "../settings";
import { Button, Label, ToggleRow } from "../ui";

export class SettingsScene extends Phaser.Scene {
  constructor() {
    super("SettingsScene");
  }

  create() {
    // Re-entering this scene previously leaked every Label/ToggleRow/Button
    // from the last run -- same bug as GameScene's.
    this.children.removeAll(true);

    const cx = this.scale.width / 2;

    new Label(this, cx, 60, "SETTINGS", "heading");

    const settings = getSettings();

    const rows: { key: keyof GameSettings; label: string }[] = [
      { key: "showFps", label: "FPS Counter" },
      { key: "showServerGhost", label: "Server Ghost" },
      { key: "showHitboxes", label: "Hitboxes" },
      { key: "showAttackHitboxes", label: "Attack Hitboxes" },
    ];

    const rowY = 140;
    const rowGap = 32;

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

    new Button(this, cx, rowY + rows.length * rowGap + 20, "BACK", {
      variant: "primary",
      onClick: () => this.scene.start("MenuScene"),
    });
  }
}
