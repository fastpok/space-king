import Phaser from "phaser";
import { Client } from "@colyseus/sdk";

export class BootScene extends Phaser.Scene {
  constructor() {
    super("BootScene");
  }

  async create() {
    const cx = this.scale.width / 2;
    const cy = this.scale.height / 2;

    this.add
      .text(cx, cy, "Connecting to server...", {
        color: "#888888",
        fontSize: "20px",
        fontFamily: "monospace",
      })
      .setOrigin(0.5);

    try {
      const client = new Client("ws://localhost:2567");
      this.scene.start("LobbyScene", { client });
    } catch {
      this.add
        .text(cx, cy + 30, "Could not connect. Retrying...", {
          color: "#ff4444",
          fontSize: "16px",
          fontFamily: "monospace",
        })
        .setOrigin(0.5);

      setTimeout(() => {
        this.scene.restart();
      }, 3000);
    }
  }
}
