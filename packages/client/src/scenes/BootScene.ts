import Phaser from "phaser";
import { Client } from "@colyseus/sdk";
import { GameRoomState } from "@slayer-king/shared";

export class BootScene extends Phaser.Scene {
  constructor() {
    super("BootScene");
  }

  async create() {
    const client = new Client("ws://localhost:2567");
    try {
      const room = await client.joinOrCreate("game", {}, GameRoomState);
      this.scene.start("GameScene", { room });
    } catch {
      this.add
        .text(10, 10, "Could not connect to server. Retrying...", {
          color: "#ff4444",
          fontSize: "18px",
        })
        .setOrigin(0, 0);

      setTimeout(() => {
        this.scene.restart();
      }, 3000);
    }
  }
}
