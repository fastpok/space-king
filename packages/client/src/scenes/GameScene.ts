import Phaser from "phaser";
import { type Room } from "@colyseus/sdk";
import { type GameRoomState, PLAYER_SIZE } from "@slayer-king/shared";
import { InputManager } from "../input/InputManager";
import { MapRenderer } from "../render/MapRenderer";

export class GameScene extends Phaser.Scene {
  private room!: Room<GameRoomState>;
  private inputManager!: InputManager;
  private mapRenderer!: MapRenderer;
  private playerGraphics = new Map<string, Phaser.GameObjects.Rectangle>();
  private lastSent = 0;

  constructor() {
    super("GameScene");
  }

  init(data: { room: Room<GameRoomState> }) {
    this.room = data.room;
  }

  create() {
    this.mapRenderer = new MapRenderer(this);
    this.mapRenderer.create();

    this.inputManager = new InputManager(
      ["a", "ArrowLeft", "ф"],
      ["d", "ArrowRight", "в"],
      ["w", " ", "ArrowUp", "ц"],
    );

    this.events.once("shutdown", () => {
      this.inputManager.destroy();
      this.mapRenderer.destroy();
    });

    this.room.onStateChange((state) => {
      this.syncPlayers(state);
    });

    this.syncPlayers(this.room.state);
  }

  update(_time: number, delta: number) {
    this.lastSent += delta;
    if (this.lastSent >= 1000 / 20) {
      this.lastSent = 0;
      this.room.send("input", this.inputManager.getState());
    }
  }

  private syncPlayers(state: GameRoomState) {
    const activeIds = new Set<string>();

    state.players.forEach((player, sessionId) => {
      activeIds.add(sessionId);

      let rect = this.playerGraphics.get(sessionId);
      if (!rect) {
        rect = this.add.rectangle(player.x, player.y, PLAYER_SIZE, PLAYER_SIZE, 0xffffff);
        rect.setOrigin(0, 0);
        this.playerGraphics.set(sessionId, rect);
      }

      rect.x = player.x;
      rect.y = player.y;
      rect.setFillStyle(player.team === "blue" ? 0x4488ff : 0xffaa00);
    });

    for (const [sessionId, rect] of this.playerGraphics) {
      if (!activeIds.has(sessionId)) {
        rect.destroy();
        this.playerGraphics.delete(sessionId);
      }
    }
  }
}
