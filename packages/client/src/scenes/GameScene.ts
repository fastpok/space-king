import Phaser from "phaser";
import { type Room } from "@colyseus/sdk";
import {
  type GameRoomState,
  SOLDIER_FRAME_WIDTH,
  SOLDIER_FRAME_HEIGHT,
  SOLDIER_HITBOX_WIDTH,
  SOLDIER_HITBOX_HEIGHT,
  ATTACK_RANGE,
  TICK_RATE,
  TILE_SIZE,
  LEVEL_MAP,
  LEVEL_MAP_DATA,
  createBody,
  applyInput,
  stepPhysics,
  type EntityBody,
  type MapData,
} from "@slayer-king/shared";
import { InputManager, type InputState } from "../input/InputManager";
import { generateTileset, TILESET_KEY } from "../render/TilesetGenerator";
import { getSettings } from "../settings";
import { ANIM_KEYS } from "../anims/characterAnims";
import { Button, Label, Panel, COLORS } from "../ui";

const INTERP_DELAY = 50;
const MAX_BUFFER = 120;
const FIXED_DT_MS = TICK_RATE * 1000;
const MAX_CATCHUP_MS = 250;
const HP_BAR_WIDTH = 32;
const HP_BAR_HEIGHT = 5;
const DECOR_SCALE = 2;
const TREE_BOTTOM_PAD = 7;
const BUSH_BOTTOM_PAD = 1;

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
  attackHitbox: Phaser.GameObjects.Rectangle;
  buffer: PosSnapshot[];
  lastX: number;
  lastY: number;
  role: string;
  team: string;
  wasAttacking: boolean;
  wasAlive: boolean;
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
  private groundLayer?: Phaser.Tilemaps.TilemapLayer | Phaser.Tilemaps.TilemapGPULayer;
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
    this.playerDisplays.clear();
    this.gameOverOverlay = undefined;
    this.localBody = undefined;
    this.pendingInputs = [];
    this.inputSeq = 0;
    this.tickAccumulator = 0;
  }

  create() {
    const sky = this.add.graphics().setDepth(-5);
    sky.fillGradientStyle(0x6ec6ff, 0x6ec6ff, 0xcdeeff, 0xcdeeff, 1);
    sky.fillRect(0, 0, this.scale.width, this.scale.height);

    generateTileset(this);
    this.map = LEVEL_MAP_DATA;

    const phaserGrid = LEVEL_MAP.grid.map((row) => row.map((gid) => gid - 1));
    const tilemap = this.make.tilemap({
      data: phaserGrid,
      tileWidth: TILE_SIZE,
      tileHeight: TILE_SIZE,
    });
    tilemap.addTilesetImage(TILESET_KEY, TILESET_KEY, TILE_SIZE, TILE_SIZE);
    this.groundLayer = tilemap.createLayer(0, TILESET_KEY);
    this.groundLayer.setDepth(-1);

    // Native-scale decor, anchored to the test map's floor top and spread
    // across the width as fractions of screen size so it scales with the map.
    const floorTopY = (this.map.rows - 4) * TILE_SIZE;
    const w = this.scale.width;
    this.add.image(w * 0.086, floorTopY + TREE_BOTTOM_PAD * DECOR_SCALE, "forest-tree-1").setOrigin(0.5, 1).setScale(DECOR_SCALE).setDepth(-1.5);
    this.add.image(w * 0.180, floorTopY + BUSH_BOTTOM_PAD * DECOR_SCALE, "forest-bush-1").setOrigin(0.5, 1).setScale(DECOR_SCALE).setDepth(-1.5);
    this.add.image(w * 0.906, floorTopY + TREE_BOTTOM_PAD * DECOR_SCALE, "forest-tree-1").setOrigin(0.5, 1).setScale(DECOR_SCALE).setDepth(-1.5);
    this.add.image(w * 0.820, floorTopY + BUSH_BOTTOM_PAD * DECOR_SCALE, "forest-bush-1").setOrigin(0.5, 1).setScale(DECOR_SCALE).setDepth(-1.5);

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
      this.groundLayer?.destroy();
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

      const showAttackHitboxes = getSettings().showAttackHitboxes;
      if (showAttackHitboxes && display.wasAttacking) {
        const bodyX = sessionId === this.room.sessionId && this.localBody
          ? this.localBody.x
          : display.buffer[display.buffer.length - 1]?.x ?? 0;
        const bodyY = sessionId === this.room.sessionId && this.localBody
          ? this.localBody.y
          : display.buffer[display.buffer.length - 1]?.y ?? 0;
        const facingRight = sessionId === this.room.sessionId && this.localBody
          ? this.localBody.facingRight
          : display.lastFacingRight;

        const attackX = facingRight
          ? bodyX + SOLDIER_HITBOX_WIDTH
          : bodyX - ATTACK_RANGE;

        display.attackHitbox.setPosition(attackX, bodyY);
        display.attackHitbox.setSize(ATTACK_RANGE, SOLDIER_HITBOX_HEIGHT);
        display.attackHitbox.setVisible(true);
      } else {
        display.attackHitbox.setVisible(false);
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
      const alive = player.alive;

      const attackKey = ANIM_KEYS[`${prefix}_attack` as keyof typeof ANIM_KEYS];
      const deathKey = ANIM_KEYS[`${prefix}_death` as keyof typeof ANIM_KEYS];

      // Track server event sequences in both branches so a death never leaves a stale
      // counter that would fire a spurious flash/attack on respawn.
      const hitChanged = player.hitSeq !== display.lastHitSeq;
      const attackChanged = player.attackSeq !== display.lastAttackSeq;
      display.lastHitSeq = player.hitSeq;
      display.lastAttackSeq = player.attackSeq;

      if (!alive) {
        // Dead: clear any in-flight hit flash / attack state and play the death anim once
        // (guarded by the current-anim check so it never restarts). The HP bar naturally
        // empties as hp hits 0.
        if (display.wasAlive) {
          this.tweens.killTweensOf(display.sprite);
          display.sprite.clearTint().setAlpha(1);
          display.wasAttacking = false;
        }
        if (display.sprite.anims.currentAnim?.key !== deathKey) {
          display.sprite.play(deathKey);
        }
        display.hpBarFill.width = HP_BAR_WIDTH * hpRatio;
        display.hpBarFill.setVisible(true);
        display.hpBarBg.setVisible(true);
      } else {
        display.hpBarFill.setFillStyle(0x44dd44);
        display.hpBarFill.width = HP_BAR_WIDTH * hpRatio;
        display.hpBarFill.setVisible(true);
        display.hpBarBg.setVisible(true);
        display.sprite.setAlpha(1);

        if (hitChanged) {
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

        // Local attacks are triggered instantly on input (see runLocalPrediction) for responsiveness;
        // remote players have no other signal, so they rely entirely on the server's attackSeq.
        if (!isLocal && attackChanged) {
          display.wasAttacking = true;
          display.sprite.play(attackKey);
        }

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
      display.wasAlive = alive;
    });

    for (const [sessionId, display] of this.playerDisplays) {
      if (!activeIds.has(sessionId)) {
        display.sprite.destroy();
        display.hpBarBg.destroy();
        display.hpBarFill.destroy();
        display.serverGhost.destroy();
        display.attackHitbox.destroy();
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

    const attackHitbox = this.add.rectangle(0, 0, ATTACK_RANGE, bodyH, 0xff6600, 0);
    attackHitbox.setStrokeStyle(1, 0xff6600, 0.6);
    attackHitbox.setOrigin(0, 0);
    attackHitbox.setDepth(6);
    attackHitbox.setVisible(false);

    return {
      sprite,
      hpBarBg,
      hpBarFill,
      serverGhost,
      hitbox,
      attackHitbox,
      buffer: [],
      lastX: 0,
      lastY: 0,
      role,
      team,
      wasAttacking: false,
      wasAlive: true,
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

    const panel = new Panel(this, cx, cy, 280, 170);
    panel.setDepth(10);

    const title = new Label(this, cx, cy - 40, `${winner.toUpperCase()} WINS!`, "heading", winner === "blue" ? "#4488ff" : COLORS.warning);
    title.setDepth(11);

    const backBtn = new Button(this, cx, cy + 40, "BACK TO LOBBY", {
      variant: "primary",
      onClick: () => this.scene.start("LobbyScene", { room: this.room }),
    });
    backBtn.setDepth(11);

    this.gameOverOverlay = panel;
  }
}
