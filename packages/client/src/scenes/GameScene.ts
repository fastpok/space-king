import Phaser from "phaser";
import { type Room } from "@colyseus/sdk";
import {
  type GameRoomState,
  SOLDIER_FRAME_WIDTH,
  SOLDIER_FRAME_HEIGHT,
  SOLDIER_HITBOX_WIDTH,
  SOLDIER_HITBOX_HEIGHT,
  TICK_RATE,
  TILE_SIZE,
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
import { ANIM_KEYS } from "../anims/characterAnims";

const INTERP_DELAY = 50;
const MAX_BUFFER = 120;
const FIXED_DT_MS = TICK_RATE * 1000;
const MAX_CATCHUP_MS = 250;
const HP_BAR_WIDTH = 32;
const HP_BAR_HEIGHT = 5;

function animPrefix(team: string, role: string): string {
  return `${role}_${team}`;
}

function sheetKey(team: string, role: string): string {
  return `${role}-${team}-idle`;
}

interface PosSnapshot {
  x: number;
  y: number;
  ts: number;
}

interface PendingInput extends InputState {
  seq: number;
}

interface PlayerDisplay {
  sprite: Phaser.GameObjects.Sprite;
  hpBarBg: Phaser.GameObjects.Rectangle;
  hpBarFill: Phaser.GameObjects.Rectangle;
  serverGhost: Phaser.GameObjects.Rectangle;
  hitbox: Phaser.GameObjects.Rectangle;
  buffer: PosSnapshot[];
  lastX: number;
  lastY: number;
  role: string;
  team: string;
  wasAttacking: boolean;
  lastHitSeq: number;
  lastAttackSeq: number;
  lastFacingRight: boolean;
  offsetX: number;
  offsetY: number;
  // displayed frame size (art frame * display scale)
  frameW: number;
  frameH: number;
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
    const sky = this.add.graphics().setDepth(-5);
    sky.fillGradientStyle(0x6ec6ff, 0x6ec6ff, 0xcdeeff, 0xcdeeff, 1);
    sky.fillRect(0, 0, this.scale.width, this.scale.height);

    this.mapRenderer = new MapRenderer(this);
    this.map = createTestMap();
    this.mapRenderer.create(this.map);

    // Native-scale decor, anchored to the test map's floor top and spread
    // across the width as fractions of screen size so it scales with the map.
    const floorTopY = (this.map.rows - 4) * TILE_SIZE;
    const w = this.scale.width;
    this.add.image(w * 0.086, floorTopY, "forest-tree-1").setOrigin(0.5, 1).setDepth(-1.5);
    this.add.image(w * 0.180, floorTopY, "forest-bush-1").setOrigin(0.5, 1).setDepth(-1.5);
    this.add.image(w * 0.906, floorTopY, "forest-tree-1").setOrigin(0.5, 1).setDepth(-1.5);
    this.add.image(w * 0.820, floorTopY, "forest-bush-1").setOrigin(0.5, 1).setDepth(-1.5);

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
      this.localBody = createBody(this.room.sessionId, localPlayer.x, localPlayer.y);
    }

    this.tickAccumulator += Math.min(delta, MAX_CATCHUP_MS);
    while (this.tickAccumulator >= FIXED_DT_MS) {
      this.tickAccumulator -= FIXED_DT_MS;

      const input = this.inputManager.getState();

      if (input.attack && this.localBody) {
        const display = this.playerDisplays.get(this.room.sessionId);
        if (display) {
          display.wasAttacking = true;
          const prefix = animPrefix(display.team, display.role);
          display.sprite.play(ANIM_KEYS[`${prefix}_attack` as keyof typeof ANIM_KEYS], true);
        }
      }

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
        display.sprite.x = this.localBody.x + display.offsetX;
        display.sprite.y = this.localBody.y + display.offsetY;
      } else {
        const buf = display.buffer;
        if (buf.length === 0) continue;

        if (buf.length === 1 || renderTime <= buf[0].ts) {
          display.sprite.x = buf[0].x + display.offsetX;
          display.sprite.y = buf[0].y + display.offsetY;
        } else if (renderTime >= buf[buf.length - 1].ts) {
          const last = buf[buf.length - 1];
          display.sprite.x = last.x + display.offsetX;
          display.sprite.y = last.y + display.offsetY;
        } else {
          for (let i = 0; i < buf.length - 1; i++) {
            const a = buf[i];
            const b = buf[i + 1];
            if (renderTime >= a.ts && renderTime <= b.ts) {
              const t = (renderTime - a.ts) / (b.ts - a.ts);
              display.sprite.x = a.x + (b.x - a.x) * t + display.offsetX;
              display.sprite.y = a.y + (b.y - a.y) * t + display.offsetY;
              break;
            }
          }
        }
      }

      const leftX = display.sprite.x + display.frameW / 2 - HP_BAR_WIDTH / 2;
      const barY = display.sprite.y - HP_BAR_HEIGHT - 2;

      display.hpBarBg.x = leftX;
      display.hpBarBg.y = barY;

      display.hpBarFill.x = leftX;
      display.hpBarFill.y = barY;

      const showHitboxes = getSettings().showHitboxes;
      if (showHitboxes) {
        display.hitbox.setVisible(true);
        if (sessionId === this.room.sessionId && this.localBody) {
          display.hitbox.x = this.localBody.x;
          display.hitbox.y = this.localBody.y;
        } else if (display.buffer.length > 0) {
          const latest = display.buffer[display.buffer.length - 1];
          display.hitbox.x = latest.x;
          display.hitbox.y = latest.y;
        }
      } else {
        display.hitbox.setVisible(false);
      }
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
        display = this.createPlayerDisplay(player.team, player.role, player.hitSeq, player.attackSeq);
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

      const role = player.role;
      const prefix = animPrefix(player.team, role);

      display.serverGhost.setSize(SOLDIER_HITBOX_WIDTH, SOLDIER_HITBOX_HEIGHT);

      const hpRatio = player.maxHp > 0 ? Math.max(0, player.hp / player.maxHp) : 0;
      display.hpBarFill.width = HP_BAR_WIDTH * hpRatio;

      // Server-authoritative events: sequence counters instead of value diffs, so a hit/attack
      // is never missed even if two happen between snapshots or hp stops changing (future shields etc).
      const attackKey = ANIM_KEYS[`${prefix}_attack` as keyof typeof ANIM_KEYS];

      if (player.hitSeq !== display.lastHitSeq) {
        // Brief white flash instead of a dedicated hit animation -- doesn't block movement/attack anims.
        this.tweens.killTweensOf(display.sprite);
        display.sprite.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
        this.tweens.add({
          targets: display.sprite,
          alpha: { from: 1, to: 1 },
          duration: 80,
          onComplete: () => display.sprite.clearTint(),
        });
      }
      display.lastHitSeq = player.hitSeq;

      // Local attacks are triggered instantly on input (see runLocalPrediction) for responsiveness;
      // remote players have no other signal, so they rely entirely on the server's attackSeq.
      if (!isLocal && player.attackSeq !== display.lastAttackSeq) {
        display.wasAttacking = true;
        display.sprite.play(attackKey);
      }
      display.lastAttackSeq = player.attackSeq;

      if (player.hp <= 0) {
        display.sprite.setAlpha(0.3);
        display.hpBarBg.setVisible(false);
        display.hpBarFill.setVisible(false);
      } else {
        display.sprite.setAlpha(1);
        display.hpBarBg.setVisible(true);
        display.hpBarFill.setVisible(true);

        const dx = player.x - display.lastX;
        const vy = player.vy;
        const grounded = isLocal && this.localBody ? this.localBody.onGround : Math.abs(vy) < 1;
        const facingRight = isLocal && this.localBody ? this.localBody.facingRight : dx < -0.5 ? false : dx > 0.5 ? true : display.lastFacingRight;
        display.lastFacingRight = facingRight;
        display.sprite.setFlipX(!facingRight);

        const currentKey = display.sprite.anims.currentAnim?.key;

        // Attack takes priority over walk/air -- otherwise resuming movement or leaving the
        // ground mid-swing (attacking while moving, or jump-attacking) instantly cuts it short.
        if (display.wasAttacking) {
          // Normally a no-op: the attack anim was already started at the trigger tick (locally
          // in runLocalPrediction, remotely above via attackSeq) and is still playing here. This
          // only fires as a resync fallback (e.g. display just got created mid-swing).
          if (currentKey !== attackKey) {
            display.sprite.play(attackKey);
          }
        } else if (isLocal && this.localBody) {
          if (this.localBody.onGround) {
            if (Math.abs(this.localBody.vx) > 0) {
              display.sprite.play(ANIM_KEYS[`${prefix}_walk` as keyof typeof ANIM_KEYS], true);
            } else {
              display.sprite.play(ANIM_KEYS[`${prefix}_idle` as keyof typeof ANIM_KEYS], true);
            }
          } else {
            display.sprite.play(ANIM_KEYS[`${prefix}_air` as keyof typeof ANIM_KEYS], true);
          }
        } else {
          if (Math.abs(dx) > 0.5 && Math.abs(vy) < 1) {
            display.sprite.play(ANIM_KEYS[`${prefix}_walk` as keyof typeof ANIM_KEYS], true);
          } else if (!grounded) {
            display.sprite.play(ANIM_KEYS[`${prefix}_air` as keyof typeof ANIM_KEYS], true);
          } else {
            display.sprite.play(ANIM_KEYS[`${prefix}_idle` as keyof typeof ANIM_KEYS], true);
          }
        }
      }

      display.lastX = player.x;
      display.lastY = player.y;
      const finalKey = display.sprite.anims.currentAnim?.key;
      const isAttackActive = finalKey === attackKey && display.sprite.anims.isPlaying;
      display.wasAttacking = display.wasAttacking && isAttackActive;
    });

    for (const [sessionId, display] of this.playerDisplays) {
      if (!activeIds.has(sessionId)) {
        display.sprite.destroy();
        display.hpBarBg.destroy();
        display.hpBarFill.destroy();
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

  private createPlayerDisplay(team: string, role: string, hitSeq: number, attackSeq: number): PlayerDisplay {
    const sKey = sheetKey(team, role);
    const frameW = SOLDIER_FRAME_WIDTH;
    const frameH = SOLDIER_FRAME_HEIGHT;
    const bodyW = SOLDIER_HITBOX_WIDTH;
    const bodyH = SOLDIER_HITBOX_HEIGHT;
    const offsetX = -(frameW - bodyW) / 2;
    const offsetY = -(frameH - bodyH);

    const sprite = this.add.sprite(0, 0, sKey, 0);
    sprite.setDepth(1);
    sprite.setOrigin(0, 0);

    const hpBarBg = this.add.rectangle(0, 0, HP_BAR_WIDTH, HP_BAR_HEIGHT, 0x000000, 0.6);
    hpBarBg.setOrigin(0, 0);
    hpBarBg.setDepth(2);

    const hpBarFill = this.add.rectangle(0, 0, HP_BAR_WIDTH, HP_BAR_HEIGHT, 0x44dd44, 1);
    hpBarFill.setOrigin(0, 0);
    hpBarFill.setDepth(3);

    const serverGhost = this.add.rectangle(0, 0, bodyW, bodyH, 0xff0000, 0);
    serverGhost.setStrokeStyle(1, 0xff0000, 0.6);
    serverGhost.setOrigin(0, 0);
    serverGhost.setDepth(5);
    serverGhost.setVisible(false);

    const hitbox = this.add.rectangle(0, 0, bodyW, bodyH, 0xffff00, 0);
    hitbox.setStrokeStyle(1, 0xffff00, 0.6);
    hitbox.setOrigin(0, 0);
    hitbox.setDepth(6);
    hitbox.setVisible(false);

    return {
      sprite,
      hpBarBg,
      hpBarFill,
      serverGhost,
      hitbox,
      buffer: [],
      lastX: 0,
      lastY: 0,
      role,
      team,
      wasAttacking: false,
      lastHitSeq: hitSeq,
      lastAttackSeq: attackSeq,
      lastFacingRight: true,
      offsetX,
      offsetY,
      frameW,
      frameH,
    };
  }

  private showGameOver(winner: string) {
    if (this.gameOverOverlay) return;

    const cx = this.scale.width / 2;
    const cy = this.scale.height / 2;

    const bg = this.add.rectangle(cx, cy, 200, 100, 0x000000, 0.8);
    bg.setDepth(10);

    const title = this.add.text(cx, cy - 25, `${winner.toUpperCase()} WINS!`, {
      fontSize: "18px",
      color: winner === "blue" ? "#4488ff" : "#ffaa00",
      fontFamily: "monospace",
      fontStyle: "bold",
    });
    title.setOrigin(0.5);
    title.setDepth(11);

    const backBtn = this.add.text(cx, cy + 15, "[ BACK TO LOBBY ]", {
      fontSize: "10px",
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
