import { Client } from "@colyseus/sdk";
import Phaser from "phaser";
import { createCharacterAnimations, loadCharacterAssets } from "../anims/index";

export class BootScene extends Phaser.Scene {
  constructor() {
    super("BootScene");
  }

  preload() {
    loadCharacterAssets(this);
  }

  create() {
    createCharacterAnimations(this);

    // `new Client(url)` only stores the URL; the actual connection happens
    // when the lobby creates or joins a room. Connection failures are shown
    // there (RoomBrowser), so there is nothing to check or retry here.
    //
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
  }
}
