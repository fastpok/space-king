import Phaser from "phaser";
import { Client } from "@colyseus/sdk";
import { loadCharacterAssets, createCharacterAnimations } from "../anims/index";

export class BootScene extends Phaser.Scene {
  constructor() {
    super("BootScene");
  }

  preload() {
    loadCharacterAssets(this);
    this.load.spritesheet("tiles", "assets/tiles/forest-tiles.png", {
      frameWidth: 16,
      frameHeight: 16,
    });
    this.load.image("forest-tree-1", "assets/decor/forest-tree-1.png");
    this.load.image("forest-bush-1", "assets/decor/forest-bush-1.png");
  }

  async create() {
    createCharacterAnimations(this);

    const cx = this.scale.width / 2;
    const cy = this.scale.height / 2;

    this.add
      .text(cx, cy, "Connecting to server...", {
        color: "#888888",
        fontSize: "12px",
        fontFamily: "monospace",
      })
      .setOrigin(0.5);

    try {
      const isLocalhost = location.hostname === "localhost";
      const url = isLocalhost
        ? "ws://localhost:2567"
        : `wss://${location.host}`;
      const client = new Client(url);
      this.scene.start("LobbyScene", { client });
    } catch {
      this.add
        .text(cx, cy + 16, "Could not connect. Retrying...", {
          color: "#ff4444",
          fontSize: "10px",
          fontFamily: "monospace",
        })
        .setOrigin(0.5);

      setTimeout(() => {
        this.scene.restart();
      }, 3000);
    }
  }
}
