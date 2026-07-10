import Phaser from "phaser";
import { type Room } from "@colyseus/sdk";
import { type GameRoomState, PLAYER_SIZE, TILE_SIZE } from "@slayer-king/shared";
import { InputManager } from "../input/InputManager";
import { MapRenderer } from "../render/MapRenderer";

const INTERP_DELAY = 50;
const MAX_BUFFER = 120;

interface PosSnapshot {
  x: number;
  y: number;
  ts: number;
}

interface PlayerDisplay {
  rect: Phaser.GameObjects.Rectangle;
  hpBar: Phaser.GameObjects.Rectangle;
  hpBg: Phaser.GameObjects.Rectangle;
  roleLabel: Phaser.GameObjects.Text;
  attackFlash: Phaser.GameObjects.Rectangle;
  buffer: PosSnapshot[];
  lastHp: number;
  lastAttack: number;
}

export class GameScene extends Phaser.Scene {
  private room!: Room<GameRoomState>;
  private inputManager!: InputManager;
  private mapRenderer!: MapRenderer;
  private playerDisplays = new Map<string, PlayerDisplay>();
  private lastSent = 0;
  private gameOverOverlay?: Phaser.GameObjects.Container;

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
      ["j", "о"],
    );

    this.room.onStateChange(() => {
      this.syncPlayers();
    });

    this.syncPlayers();

    this.events.once("shutdown", () => {
      this.inputManager.destroy();
      this.mapRenderer.destroy();
    });
  }

  update(_time: number, delta: number) {
    if (this.room.state.phase === "gameover") return;

    this.lastSent += delta;
    if (this.lastSent >= 1000 / 20) {
      this.lastSent = 0;
      this.room.send("input", this.inputManager.getState());
    }

    this.interpolatePlayers();
  }

  private interpolatePlayers() {
    const now = performance.now();
    const renderTime = now - INTERP_DELAY;

    for (const [, display] of this.playerDisplays) {
      const buf = display.buffer;
      if (buf.length === 0) continue;

      if (buf.length === 1 || renderTime <= buf[0].ts) {
        display.rect.x = buf[0].x;
        display.rect.y = buf[0].y;
      } else if (renderTime >= buf[buf.length - 1].ts) {
        const last = buf[buf.length - 1];
        display.rect.x = last.x;
        display.rect.y = last.y;
      } else {
        for (let i = 0; i < buf.length - 1; i++) {
          const a = buf[i];
          const b = buf[i + 1];
          if (renderTime >= a.ts && renderTime <= b.ts) {
            const t = (renderTime - a.ts) / (b.ts - a.ts);
            display.rect.x = a.x + (b.x - a.x) * t;
            display.rect.y = a.y + (b.y - a.y) * t;
            break;
          }
        }
      }

      const rSize = display.rect.width;
      const centerX = display.rect.x + rSize / 2;

      display.hpBg.x = centerX;
      display.hpBg.y = display.rect.y - display.hpBg.height - 2;

      display.hpBar.x = display.rect.x;
      display.hpBar.y = display.rect.y - display.hpBar.height - 2;

      display.roleLabel.x = centerX;
      display.roleLabel.y = display.rect.y + rSize + 2;
    }
  }

  private syncPlayers() {
    const state = this.room.state;

    if (state.phase === "lobby") {
      this.scene.start("LobbyScene", { room: this.room });
      return;
    }

    if (state.phase === "gameover") {
      this.showGameOver(state.winner);
      return;
    }

    const now = performance.now();
    const activeIds = new Set<string>();

    state.players.forEach((player, sessionId) => {
      activeIds.add(sessionId);

      let display = this.playerDisplays.get(sessionId);
      if (!display) {
        display = this.createPlayerDisplay(player.role);
        this.playerDisplays.set(sessionId, display);
      }

      display.buffer.push({ x: player.x, y: player.y, ts: now });
      while (display.buffer.length > MAX_BUFFER) {
        display.buffer.shift();
      }

      display.lastAttack = Date.now();

      if (sessionId === this.room.sessionId) {
        display.rect.setStrokeStyle(2, 0xffffff, 1);
      } else {
        display.rect.setStrokeStyle(0);
      }

      const rSize = player.role === "king" ? TILE_SIZE + 4 : PLAYER_SIZE;
      if (display.rect.width !== rSize) {
        display.rect.setSize(rSize, rSize);
      }

      if (player.role === "king") {
        display.rect.setFillStyle(player.team === "blue" ? 0x3355aa : 0xaa7733);
      } else {
        display.rect.setFillStyle(player.team === "blue" ? 0x4488ff : 0xffaa00);
      }

      const hpPercent = player.hp / Math.max(player.maxHp, 1);
      const barWidth = rSize;

      display.hpBg.width = barWidth;
      display.hpBar.width = Math.max(0, barWidth * hpPercent);
      display.hpBar.setFillStyle(hpPercent > 0.5 ? 0x44cc44 : hpPercent > 0.25 ? 0xcccc44 : 0xcc4444);
      display.roleLabel.setText(player.role === "king" ? "K" : "W");

      if (player.hp <= 0) {
        display.rect.setAlpha(0.3);
        display.hpBar.setVisible(false);
        display.hpBg.setVisible(false);
        display.roleLabel.setVisible(false);
      } else {
        display.rect.setAlpha(1);
        display.hpBar.setVisible(true);
        display.hpBg.setVisible(true);
        display.roleLabel.setVisible(player.alive);
      }
    });

    for (const [sessionId, display] of this.playerDisplays) {
      if (!activeIds.has(sessionId)) {
        display.rect.destroy();
        display.hpBar.destroy();
        display.hpBg.destroy();
        display.roleLabel.destroy();
        display.attackFlash.destroy();
        this.playerDisplays.delete(sessionId);
      }
    }
  }

  private createPlayerDisplay(role: string): PlayerDisplay {
    const size = role === "king" ? TILE_SIZE : PLAYER_SIZE;

    const rect = this.add.rectangle(0, 0, size, size, 0xffffff);
    rect.setDepth(1);
    rect.setOrigin(0, 0);

    const hpBg = this.add.rectangle(0, 0, size, 4, 0x333333);
    hpBg.setDepth(2);
    hpBg.setOrigin(0.5, 0);

    const hpBar = this.add.rectangle(0, 0, size, 4, 0x44cc44);
    hpBar.setDepth(3);
    hpBar.setOrigin(0, 0);

    const roleLabel = this.add.text(0, 0, role === "king" ? "K" : "W", {
      fontSize: "10px",
      color: "#ffffff",
      fontFamily: "monospace",
    });
    roleLabel.setDepth(4);
    roleLabel.setOrigin(0.5, 0);

    const attackFlash = this.add.rectangle(0, 0, size * 2, size, 0xff4444, 0);
    attackFlash.setDepth(0);
    attackFlash.setAlpha(0);

    return {
      rect,
      hpBar,
      hpBg,
      roleLabel,
      attackFlash,
      buffer: [],
      lastHp: 0,
      lastAttack: 0,
    };
  }

  private showGameOver(winner: string) {
    if (this.gameOverOverlay) return;

    const cx = this.scale.width / 2;
    const cy = this.scale.height / 2;

    const bg = this.add.rectangle(cx, cy, 400, 200, 0x000000, 0.8);
    bg.setDepth(10);

    const title = this.add.text(cx, cy - 50, `${winner.toUpperCase()} WINS!`, {
      fontSize: "36px",
      color: winner === "blue" ? "#4488ff" : "#ffaa00",
      fontFamily: "monospace",
      fontStyle: "bold",
    });
    title.setOrigin(0.5);
    title.setDepth(11);

    const backBtn = this.add.text(cx, cy + 30, "[ BACK TO LOBBY ]", {
      fontSize: "20px",
      color: "#44ff44",
      fontFamily: "monospace",
      fontStyle: "bold",
    });
    backBtn.setOrigin(0.5);
    backBtn.setDepth(11);
    backBtn.setInteractive({ useHandCursor: true });

    backBtn.on("pointerover", () => backBtn.setColor("#88ff88"));
    backBtn.on("pointerout", () => backBtn.setColor("#44ff44"));
    backBtn.on("pointerdown", () => {
      this.scene.start("LobbyScene", { room: this.room });
    });

    this.gameOverOverlay = this.add.container(0, 0, [bg, title, backBtn]);
    this.gameOverOverlay.setDepth(10);
  }
}
