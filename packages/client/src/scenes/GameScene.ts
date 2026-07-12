import Phaser from "phaser";
import { type Room } from "@colyseus/sdk";
import {
  type GameRoomState,
  TILE_SIZE,
  KING_HITBOX_WIDTH,
  KING_HITBOX_HEIGHT,
  SOLDIER_HITBOX_WIDTH,
  SOLDIER_HITBOX_HEIGHT,
  KING_FRAME_WIDTH,
  KING_FRAME_HEIGHT,
  SOLDIER_FRAME_WIDTH,
  SOLDIER_FRAME_HEIGHT,
  TICK_RATE,
  createTestMap,
  createBody,
  applyInput,
  stepPhysics,
  type EntityBody,
  type MapData,
} from "@slayer-king/shared";
import { InputManager, type InputState } from "../input/InputManager";
import { MapRenderer } from "../render/MapRenderer";
import { getSettings } from "../settings";

const INTERP_DELAY = 50;
const MAX_BUFFER = 120;
const FIXED_DT_MS = TICK_RATE * 1000;
const MAX_CATCHUP_MS = 250;

interface PosSnapshot {
  x: number;
  y: number;
  ts: number;
}

interface PendingInput extends InputState {
  seq: number;
}

interface PlayerDisplay {
  rect: Phaser.GameObjects.Rectangle;
  hpBar: Phaser.GameObjects.Rectangle;
  hpBg: Phaser.GameObjects.Rectangle;
  roleLabel: Phaser.GameObjects.Text;
  attackFlash: Phaser.GameObjects.Rectangle;
  serverGhost: Phaser.GameObjects.Rectangle;
  buffer: PosSnapshot[];
  lastHp: number;
  lastAttack: number;
}

export class GameScene extends Phaser.Scene {
  private room!: Room<GameRoomState>;
  private inputManager!: InputManager;
  private mapRenderer!: MapRenderer;
  private playerDisplays = new Map<string, PlayerDisplay>();
  private gameOverOverlay?: Phaser.GameObjects.Container;

  private map!: MapData;
  private localBody?: EntityBody;
  private pendingInputs: PendingInput[] = [];
  private inputSeq = 0;
  private tickAccumulator = 0;

  constructor() {
    super("GameScene");
  }

  init(data: { room: Room<GameRoomState> }) {
    this.room = data.room;
  }

  create() {
    this.mapRenderer = new MapRenderer(this);
    this.map = createTestMap();
    this.mapRenderer.create(this.map);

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

    this.runLocalPrediction(delta);
    this.interpolatePlayers();
  }

  private runLocalPrediction(delta: number) {
    const localPlayer = this.room.state.players.get(this.room.sessionId);
    const canPredict = this.room.state.phase === "playing" && localPlayer?.alive;

    if (!canPredict) {
      this.tickAccumulator = 0;
      this.pendingInputs = [];
      this.localBody = undefined;
      return;
    }

    if (!this.localBody) {
      this.localBody = createBody(this.room.sessionId, localPlayer.x, localPlayer.y, localPlayer.role as "king" | "soldier");
    }

    this.tickAccumulator += Math.min(delta, MAX_CATCHUP_MS);
    while (this.tickAccumulator >= FIXED_DT_MS) {
      this.tickAccumulator -= FIXED_DT_MS;

      const input = this.inputManager.getState();
      this.stepOnce(input);

      const pending: PendingInput = { seq: ++this.inputSeq, ...input };
      this.pendingInputs.push(pending);
      this.room.send("input", pending);
    }
  }

  private interpolatePlayers() {
    const now = performance.now();
    const renderTime = now - INTERP_DELAY;

    for (const [sessionId, display] of this.playerDisplays) {
      if (sessionId === this.room.sessionId && this.localBody) {
        display.rect.x = this.localBody.x;
        display.rect.y = this.localBody.y;
      } else {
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

      const isLocal = sessionId === this.room.sessionId;

      if (isLocal) {
        this.reconcileLocalPlayer(player.x, player.y, player.vy, player.lastProcessedInputSeq);
        if (getSettings().showServerGhost) {
          display.serverGhost.setVisible(true);
          display.serverGhost.x = player.x;
          display.serverGhost.y = player.y;
        } else {
          display.serverGhost.setVisible(false);
        }
        if (!this.localBody) {
          display.buffer.push({ x: player.x, y: player.y, ts: now });
          while (display.buffer.length > MAX_BUFFER) {
            display.buffer.shift();
          }
        }
      } else {
        display.buffer.push({ x: player.x, y: player.y, ts: now });
        while (display.buffer.length > MAX_BUFFER) {
          display.buffer.shift();
        }
      }

      display.lastAttack = Date.now();

      if (isLocal) {
        display.rect.setStrokeStyle(2, 0xffffff, 1);
      } else {
        display.rect.setStrokeStyle(0);
      }

      const rSize = player.role === "king" ? TILE_SIZE + 4 : TILE_SIZE - 2;
      if (display.rect.width !== rSize) {
        display.rect.setSize(rSize, rSize);
        display.serverGhost.setSize(rSize, rSize);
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
      display.roleLabel.setText(player.role === "king" ? "K" : "S");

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
        display.serverGhost.destroy();
        this.playerDisplays.delete(sessionId);
      }
    }
  }

  private reconcileLocalPlayer(serverX: number, serverY: number, serverVy: number, lastProcessedSeq: number) {
    if (!this.localBody) return;

    this.pendingInputs = this.pendingInputs.filter((input) => input.seq > lastProcessedSeq);

    this.localBody.x = serverX;
    this.localBody.y = serverY;
    this.localBody.vy = serverVy;

    for (const input of this.pendingInputs) {
      this.stepOnce(input);
    }
  }

  private stepOnce(input: InputState) {
    applyInput(this.localBody!, input);
    stepPhysics(this.localBody!, this.map, TICK_RATE);
  }

  private createPlayerDisplay(role: string): PlayerDisplay {
    const size = role === "king" ? TILE_SIZE : TILE_SIZE - 2;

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

    const serverGhost = this.add.rectangle(0, 0, size, size, 0xff0000, 0);
    serverGhost.setStrokeStyle(1, 0xff0000, 0.6);
    serverGhost.setOrigin(0, 0);
    serverGhost.setDepth(5);
    serverGhost.setVisible(false);

    return {
      rect,
      hpBar,
      hpBg,
      roleLabel,
      attackFlash,
      serverGhost,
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
