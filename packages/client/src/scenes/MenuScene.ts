import Phaser from "phaser";
import { getSettings } from "../settings";

export class MenuScene extends Phaser.Scene {
  constructor() {
    super("MenuScene");
  }

  create() {
    if (getSettings().showFps && !this.scene.isActive("FpsScene")) {
      this.scene.launch("FpsScene");
    }

    const cx = this.scale.width / 2;
    const cy = this.scale.height / 2;

    this.add.text(cx, cy - 80, "SLAYER KING", {
      fontSize: "56px",
      color: "#ffcc00",
      fontFamily: "monospace",
      fontStyle: "bold",
    }).setOrigin(0.5);

    this.add.text(cx, cy - 20, "2D Platformer PvP", {
      fontSize: "20px",
      color: "#8899aa",
      fontFamily: "monospace",
    }).setOrigin(0.5);

    const playBtn = this.add.text(cx, cy + 60, "[ PLAY ]", {
      fontSize: "28px",
      color: "#44ff44",
      fontFamily: "monospace",
      fontStyle: "bold",
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });

    playBtn.on("pointerover", () => {
      playBtn.setColor("#88ff88");
    });

    playBtn.on("pointerout", () => {
      playBtn.setColor("#44ff44");
    });

    playBtn.on("pointerdown", () => {
      this.scene.start("BootScene");
    });

    const settingsBtn = this.add.text(cx, cy + 100, "[ SETTINGS ]", {
      fontSize: "22px",
      color: "#44aaff",
      fontFamily: "monospace",
      fontStyle: "bold",
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });

    settingsBtn.on("pointerover", () => {
      settingsBtn.setColor("#88ccff");
    });

    settingsBtn.on("pointerout", () => {
      settingsBtn.setColor("#44aaff");
    });

    settingsBtn.on("pointerdown", () => {
      this.scene.start("SettingsScene");
    });

    this.add.text(cx, cy + 140, "Made with Phaser 4 + Colyseus", {
      fontSize: "12px",
      color: "#556677",
      fontFamily: "monospace",
    }).setOrigin(0.5);
  }
}
