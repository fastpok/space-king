import Phaser from "phaser";
import { Client } from "@colyseus/sdk";
import { GameRoomState } from "@slayer-king/shared";

export class BootScene extends Phaser.Scene {
  constructor() {
    super("BootScene");
  }

  async create() {
    const client = new Client("ws://localhost:2567");
    const room = await client.joinOrCreate("game", {}, GameRoomState);

    this.scene.start("GameScene", { room });
  }
}
