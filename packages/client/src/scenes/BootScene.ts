import Phaser from "phaser";
import { drawMenuBackdrop } from "../ui/menuBackdrop";
import { Client } from "@colyseus/sdk";
import { loadCharacterAssets, createCharacterAnimations } from "../anims/index";
import { Label, COLORS } from "../ui";

export class BootScene extends Phaser.Scene {
  constructor() {
    super("BootScene");
  }

  preload() {
    loadCharacterAssets(this);
  }

  async create() {
    createCharacterAnimations(this);
    drawMenuBackdrop(this);

    const cx = this.scale.width / 2;
    const cy = this.scale.height / 2;

    this.add.image(cx, cy - 84, "ui-logo");
    const status = new Label(this, cx, cy + 44, "CONNECTING...", "heading");

    try {
      // In dev the client runs on Vite (3000) and talks to Colyseus directly,
      // so it has to dial the server port. This also works over the LAN as
      // long as the container publishes 2567 alongside 3000.
      // In production the client goes through the nginx origin, which proxies
      // WebSocket upgrades to the game server.
      const wsProtocol = location.protocol === "https:" ? "wss" : "ws";
      const url = import.meta.env.DEV
        ? `ws://${location.hostname}:2567`
        : `${wsProtocol}://${location.host}`;
      const client = new Client(url);
      this.scene.start("LobbyScene", { client });
    } catch {
      status.setText("Retrying connection...").setColor(COLORS.danger);

      this.time.delayedCall(3000, () => this.scene.restart());
    }
  }
}
