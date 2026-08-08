import Phaser from "phaser";
import { getSettings, setSetting } from "../settings";

export class SettingsScene extends Phaser.Scene {
  constructor() {
    super("SettingsScene");
  }

  create() {
    const cx = this.scale.width / 2;
    const cy = this.scale.height / 2;

    this.add
      .text(cx, 40, "SETTINGS", {
        fontSize: "18px",
        color: "#ffcc00",
        fontFamily: "monospace",
        fontStyle: "bold",
      })
      .setOrigin(0.5);

    const settings = getSettings();

    const rowY = cy - 10;
    const gap = 20;

    const rows = [
      {
        key: "showFps" as const,
        label: "FPS Counter",
      },
      {
        key: "showServerGhost" as const,
        label: "Server Ghost",
      },
      {
        key: "showHitboxes" as const,
        label: "Hitboxes",
      },
    ];

    for (let i = 0; i < rows.length; i++) {
      const { key, label } = rows[i];
      const y = rowY + i * gap;

      const toggleText = this.add
        .text(cx - 40, y, this.formatToggle(settings[key]), {
          fontSize: "11px",
          color: "#aaaaaa",
          fontFamily: "monospace",
        })
        .setOrigin(0.5);

      const labelText = this.add
        .text(cx + 20, y, label, {
          fontSize: "11px",
          color: "#ffffff",
          fontFamily: "monospace",
        })
        .setOrigin(0, 0.5);

      const hitZone = this.add
        .rectangle(cx, y, 160, gap, 0x000000, 0)
        .setInteractive({ useHandCursor: true });

      hitZone.on("pointerdown", () => {
        const val = getSettings()[key];
        setSetting(key, !val);
        toggleText.setText(this.formatToggle(!val));

        if (key === "showFps") {
          if (!val) {
            this.scene.launch("FpsScene");
          } else {
            this.scene.stop("FpsScene");
          }
        }
      });

      hitZone.on("pointerover", () => {
        toggleText.setColor("#ffffff");
        labelText.setColor("#ffcc00");
      });

      hitZone.on("pointerout", () => {
        toggleText.setColor("#aaaaaa");
        labelText.setColor("#ffffff");
      });
    }

    const backBtn = this.add
      .text(cx, rowY + rows.length * gap + 20, "[ BACK ]", {
        fontSize: "14px",
        color: "#44ff44",
        fontFamily: "monospace",
        fontStyle: "bold",
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });

    backBtn.on("pointerover", () => backBtn.setColor("#88ff88"));
    backBtn.on("pointerout", () => backBtn.setColor("#44ff44"));
    backBtn.on("pointerdown", () => {
      this.scene.start("MenuScene");
    });
  }

  private formatToggle(on: boolean): string {
    return on ? "[x]" : "[ ]";
  }
}
