import Phaser from "phaser";
import { type Room } from "@colyseus/sdk";
import {
  type GameRoomState,
  TICK_RATE,
  TILE_SIZE,
  MAP_WIDTH,
  BASE_ZONE_WIDTH,
  ATTACK_HITBOX_REACH,
  KING_KILLS_TO_WIN,
  RESOURCE_WIN_SCORE,
  FLOOR_TOP_Y,
  LEVEL_MAP,
  LEVEL_MAP_DATA,
  ROLE_CONFIG,
  decodeRole,
  createBody,
  stepBody,
  type EntityBody,
  type MapData,
} from "@slayer-king/shared";
import { InputManager, type InputState } from "../input/InputManager";
import { generateTileset, TILESET_KEY, generateResourceTexture, RESOURCE_KEY } from "../render/TilesetGenerator";
import { getSettings } from "../settings";
import { ANIM_KEYS } from "../anims/characterAnims";
import { decideAnimation } from "../anims/animationDirector";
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
  private resourceDisplays = new Map<string, Phaser.GameObjects.Image>();
  private scoreLabelBlue?: Label;
  private scoreLabelGold?: Label;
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
    this.resourceDisplays.clear();
    this.scoreLabelBlue = undefined;
    this.scoreLabelGold = undefined;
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
    generateResourceTexture(this);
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

    // Native-scale decor, anchored to the map's floor top and spread across
    // the width as fractions of screen size so it scales with the map.
    const floorTopY = FLOOR_TOP_Y;
    const w = this.scale.width;
    this.add.image(w * 0.086, floorTopY + TREE_BOTTOM_PAD * DECOR_SCALE, "forest-tree-1").setOrigin(0.5, 1).setScale(DECOR_SCALE).setDepth(-1.5);
    this.add.image(w * 0.180, floorTopY + BUSH_BOTTOM_PAD * DECOR_SCALE, "forest-bush-1").setOrigin(0.5, 1).setScale(DECOR_SCALE).setDepth(-1.5);
    this.add.image(w * 0.906, floorTopY + TREE_BOTTOM_PAD * DECOR_SCALE, "forest-tree-1").setOrigin(0.5, 1).setScale(DECOR_SCALE).setDepth(-1.5);
    this.add.image(w * 0.820, floorTopY + BUSH_BOTTOM_PAD * DECOR_SCALE, "forest-bush-1").setOrigin(0.5, 1).setScale(DECOR_SCALE).setDepth(-1.5);

    // Base markers -- resources delivered within BASE_ZONE_WIDTH of each team's
    // edge score, so the marker sits at the center of that zone.
    this.add.image(BASE_ZONE_WIDTH / 2, floorTopY, "base-marker").setOrigin(0.5, 1).setTint(0x4488ff).setDepth(-1.4);
    this.add.image(MAP_WIDTH - BASE_ZONE_WIDTH / 2, floorTopY, "base-marker").setOrigin(0.5, 1).setTint(0xffaa00).setDepth(-1.4);

    this.inputManager = new InputManager(
      ["a", "ArrowLeft", "ф"],
      ["d", "ArrowRight", "в"],
      ["w", " ", "ArrowUp", "ц"],
      ["j", "о"],
    );

    const hudX = this.scale.width / 2;
    this.scoreLabelBlue = new Label(this, hudX, 6, "", "heading", "#4488ff").setOrigin(0.5, 0).setAlign("center");
    this.scoreLabelBlue.setDepth(20);
    this.scoreLabelGold = new Label(this, hudX, 32, "", "heading", COLORS.warning).setOrigin(0.5, 0).setAlign("center");
    this.scoreLabelGold.setDepth(20);

    const stateHandler = () => {
      this.syncPlayers();
      this.syncResources();
      this.updateScoreLabel();
    };
    this.room.onStateChange(stateHandler);

    this.syncPlayers();
    this.syncResources();
    this.updateScoreLabel();

    this.events.once("shutdown", () => {
      // Restarting this scene into the same room (replaying without leaving)
      // previously leaked every sprite/rectangle/image from the last run --
      // they were never destroyed, just orphaned when playerDisplays/
      // resourceDisplays got cleared in the next init(). removeAll(true)
      // destroys everything this scene added; the state listener is removed
      // separately since it lives on the persistent `room`, not the scene.
      this.inputManager.destroy();
      this.room.onStateChange.remove(stateHandler);
      this.children.removeAll(true);
    });
  }

  update(_time: number, delta: number) {
    if (this.room.state.phase === "gameover") return;

    this.runLocalPrediction(delta);
    this.interpolatePlayers();
    this.updateCarriedResources();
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
      const role = decodeRole(localPlayer.role);
      this.localBody = createBody(this.room.sessionId, localPlayer.x, localPlayer.y, role);
    }

    this.tickAccumulator += Math.min(delta, MAX_CATCHUP_MS);
    while (this.tickAccumulator >= FIXED_DT_MS) {
      this.tickAccumulator -= FIXED_DT_MS;

      const input = this.inputManager.getState();
      this.stepOnce(input);

      // Only fires the dash anim once applyInput actually accepted the dash
      // (cooldown respected) -- matches what remote players see via attackSeq.
      if (this.localBody.dashTimer > 0) {
        const display = this.playerDisplays.get(this.room.sessionId);
        if (display) {
          const prefix = animPrefix(display.team, display.role);
          const attackKey = ANIM_KEYS[`${prefix}_attack` as keyof typeof ANIM_KEYS];
          display.wasAttacking = true;
          if (display.sprite.anims.currentAnim?.key !== attackKey) {
            display.sprite.play(attackKey);
          }
        }
      }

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
        // The dash-attack's hitbox is a blade zone below the body's feet,
        // not the body itself -- see GameRoom.checkDashHits.
        const bodyX = sessionId === this.room.sessionId && this.localBody
          ? this.localBody.x
          : display.buffer[display.buffer.length - 1]?.x ?? 0;
        const bodyY = sessionId === this.room.sessionId && this.localBody
          ? this.localBody.y
          : display.buffer[display.buffer.length - 1]?.y ?? 0;
        const roleCfg = ROLE_CONFIG[decodeRole(display.role)];

        display.attackHitbox.setPosition(bodyX, bodyY + roleCfg.hitboxH);
        display.attackHitbox.setSize(roleCfg.hitboxW, ATTACK_HITBOX_REACH);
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
      // Pending players (joined mid-match, still on the lobby-style team/
      // role picker) have no server-side body yet. Rendering them anyway
      // would either freeze them mid-"death" pose (alive is false while
      // pending) or, once they pick a different team/role than the
      // defaults they joined with, leave their sprite stuck on the stale
      // spritesheet it was created with -- a display is only built once,
      // on first sight, and never rebuilt. Skip them until they confirm,
      // at which point their display gets created fresh against the
      // team/role they actually locked in.
      if (player.pending) return;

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
      const roleCfg = ROLE_CONFIG[decodeRole(role)];

      display.serverGhost.setSize(roleCfg.hitboxW, roleCfg.hitboxH);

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

      const decision = decideAnimation({
        alive,
        wasAlive: display.wasAlive,
        isLocal,
        wasAttacking: display.wasAttacking,
        hitChanged,
        attackChanged,
        local: isLocal && this.localBody
          ? { onGround: this.localBody.onGround, vx: this.localBody.vx, facingRight: this.localBody.facingRight }
          : null,
        dx: player.x - display.lastX,
        vy: player.vy,
        previousFacingRight: display.lastFacingRight,
      });

      if (alive) display.hpBarFill.setFillStyle(0x44dd44);
      display.hpBarFill.width = HP_BAR_WIDTH * hpRatio;
      display.hpBarFill.setVisible(true);
      display.hpBarBg.setVisible(true);

      if (decision.clearHitFlashOnDeath) {
        this.tweens.killTweensOf(display.sprite);
        display.sprite.clearTint().setAlpha(1);
      } else if (alive) {
        display.sprite.setAlpha(1);
      }

      if (decision.triggerHitFlash) {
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

      if (decision.facingRight !== null) {
        display.lastFacingRight = decision.facingRight;
        display.sprite.setFlipX(!decision.facingRight);
      }

      const currentKey = display.sprite.anims.currentAnim?.key;
      switch (decision.action.kind) {
        case "death":
          if (currentKey !== deathKey) display.sprite.play(deathKey);
          break;
        case "attack":
          // force=false is normally a no-op: the attack anim was already started at the
          // trigger tick (locally in runLocalPrediction, remotely via attackSeq above) and
          // is still playing here. It only fires as a resync fallback (e.g. display just
          // got created mid-swing).
          if (decision.action.force || currentKey !== attackKey) display.sprite.play(attackKey);
          break;
        case "movement":
          display.sprite.play(ANIM_KEYS[`${prefix}_${decision.action.key}` as keyof typeof ANIM_KEYS], true);
          break;
      }

      display.lastX = player.x;
      display.lastY = player.y;
      const finalKey = display.sprite.anims.currentAnim?.key;
      const isAttackActive = finalKey === attackKey && display.sprite.anims.isPlaying;
      display.wasAttacking = decision.wasAttacking && isAttackActive;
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
    stepBody(this.localBody!, this.map, input, TICK_RATE);
  }

  private createPlayerDisplay(team: string, role: string, hitSeq: number, attackSeq: number): PlayerDisplay {
    const sKey = sheetKey(team, role);
    const roleCfg = ROLE_CONFIG[decodeRole(role)];
    const frameW = roleCfg.frameW;
    const frameH = roleCfg.frameH;
    const bodyW = roleCfg.hitboxW;
    const bodyH = roleCfg.hitboxH;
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
    serverGhost.setStrokeStyle(2, 0xff0000, 0.6);
    serverGhost.setOrigin(0, 0);
    serverGhost.setDepth(5);
    serverGhost.setVisible(false);

    const hitbox = this.add.rectangle(0, 0, bodyW, bodyH, 0xffff00, 0);
    hitbox.setStrokeStyle(2, 0xffff00, 0.6);
    hitbox.setOrigin(0, 0);
    hitbox.setDepth(6);
    hitbox.setVisible(false);

    const attackHitbox = this.add.rectangle(0, 0, bodyW, bodyH, 0xff00ff, 0);
    attackHitbox.setStrokeStyle(2, 0xff00ff, 0.9);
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

  private syncResources() {
    const state = this.room.state;
    const activeIds = new Set<string>();

    state.resources.forEach((resource, id) => {
      activeIds.add(id);

      let image = this.resourceDisplays.get(id);
      if (!image) {
        image = this.add.image(0, 0, RESOURCE_KEY);
        image.setDepth(4);
        this.resourceDisplays.set(id, image);
      }

      if (!resource.carriedBy) {
        image.setPosition(resource.x, resource.y);
      }
      image.setVisible(resource.active || !!resource.carriedBy);
    });

    for (const [id, image] of this.resourceDisplays) {
      if (!activeIds.has(id)) {
        image.destroy();
        this.resourceDisplays.delete(id);
      }
    }
  }

  private updateCarriedResources() {
    const state = this.room.state;

    state.resources.forEach((resource, id) => {
      if (!resource.carriedBy) return;

      const image = this.resourceDisplays.get(id);
      const carrierDisplay = this.playerDisplays.get(resource.carriedBy);
      if (!image || !carrierDisplay) return;

      // Mirrors the server's carrierBody.x + width/2, carrierBody.y - 10 (GameRoom.updateResources),
      // but derived from the carrier's client-rendered/interpolated sprite so the resource
      // doesn't lag a network tick behind the character it's riding on.
      const roleCfg = ROLE_CONFIG[decodeRole(carrierDisplay.role)];
      const bodyX = carrierDisplay.sprite.x - carrierDisplay.offsetX;
      const bodyY = carrierDisplay.sprite.y - carrierDisplay.offsetY;
      image.setPosition(bodyX + roleCfg.hitboxW / 2, bodyY - 10);
    });
  }

  private updateScoreLabel() {
    const state = this.room.state;
    this.scoreLabelBlue?.setText(
      `BLUE   ${state.blueScore}/${KING_KILLS_TO_WIN} kills   ${state.blueResources}/${RESOURCE_WIN_SCORE} resources`
    );
    this.scoreLabelGold?.setText(
      `GOLD   ${state.goldScore}/${KING_KILLS_TO_WIN} kills   ${state.goldResources}/${RESOURCE_WIN_SCORE} resources`
    );
  }

  private showGameOver(winner: string) {
    if (this.gameOverOverlay) return;

    const cx = this.scale.width / 2;
    const cy = this.scale.height / 2;

    const panel = new Panel(this, cx, cy, 280, 170);
    panel.setDepth(10);

    const winCondition = this.room.state.winCondition === "economic" ? "Economic Victory" : "Military Victory";
    const title = new Label(this, cx, cy - 48, `${winner.toUpperCase()} WINS!`, "heading", winner === "blue" ? "#4488ff" : COLORS.warning);
    title.setDepth(11);

    const subtitle = new Label(this, cx, cy - 20, winCondition, "body", COLORS.muted);
    subtitle.setDepth(11);

    const backBtn = new Button(this, cx, cy + 40, "BACK TO LOBBY", {
      variant: "primary",
      onClick: () => this.scene.start("LobbyScene", { room: this.room }),
    });
    backBtn.setDepth(11);

    this.gameOverOverlay = panel;
  }
}
