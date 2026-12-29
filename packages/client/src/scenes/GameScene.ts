import { type InputHandle, Predict, type Room } from "@colyseus/sdk";
import {
  ATTACK_HITBOX_REACH,
  createBody,
  decodeRole,
  type EntityBody,
  type GameRoomState,
  KING_KILLS_TO_WIN,
  LEVEL_MAP_DATA,
  type MapData,
  MoveInput,
  RESOURCE_WIN_SCORE,
  ROLE_CONFIG,
  readPlayerIntoBody,
  stepBody,
} from "@space-king/shared";
import Phaser from "phaser";
import { decideAnimation } from "../anims/animationDirector";
import { animationKey } from "../anims/characterAnims";
import { isTouchDevice } from "../input/device";
import { InputManager } from "../input/InputManager";
import { TouchControls } from "../input/TouchControls";
import { drawArena, RESOURCE_KEY } from "../render/arena";
import { getSettings } from "../settings";
import { Button, COLORS, Label, Panel } from "../ui";

const INTERP_DELAY = 50;

interface PlayerDisplay {
  sprite: Phaser.GameObjects.Sprite;
  serverGhost: Phaser.GameObjects.Rectangle;
  hitbox: Phaser.GameObjects.Rectangle;
  attackHitbox: Phaser.GameObjects.Rectangle;
  lastX: number;
  role: string;
  team: string;
  wasAttacking: boolean;
  wasAlive: boolean;
  lastHitSeq: number;
  lastAttackSeq: number;
  lastFacingRight: boolean;
  offsetX: number;
  offsetY: number;
}

export class GameScene extends Phaser.Scene {
  private room!: Room<GameRoomState>;
  private inputManager!: InputManager;
  private touchControls?: TouchControls;
  private playerDisplays = new Map<string, PlayerDisplay>();
  private resourceDisplays = new Map<string, Phaser.GameObjects.Image>();
  private scoreLabelBlue?: Label;
  private scoreLabelGold?: Label;
  private gameOverOverlay?: Phaser.GameObjects.Container;

  private map!: MapData;
  private predict!: Predict<GameRoomState>;
  private inputHandle!: InputHandle<MoveInput>;
  private detachPlayers?: () => void;
  private world?: { body: EntityBody };
  private me?: { dispose(): void; reset(): void; value(field: "x" | "y"): number };
  private predicting = false;
  private localWasDashing = false;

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
    this.detachPlayers = undefined;
    this.world = undefined;
    this.me = undefined;
    this.predicting = false;
    this.localWasDashing = false;
    this.touchControls = undefined;
  }

  create() {
    drawArena(this);
    this.map = LEVEL_MAP_DATA;

    if (isTouchDevice()) this.touchControls = new TouchControls(this);
    this.inputManager = new InputManager(
      ["a", "ArrowLeft", "ф"],
      ["d", "ArrowRight", "в"],
      ["w", " ", "ArrowUp", "ц"],
      ["j", "о"],
      () =>
        this.touchControls?.getState() ?? { left: false, right: false, jump: false, attack: false },
    );

    // Native Colyseus 0.18 prediction: `attachAll` smooths remote players
    // between snapshots; the local player gets a SimReconciler in
    // ensurePrediction() once they are alive and the match is running.
    this.predict = Predict.get(this.room, { mode: "lerp", delay: INTERP_DELAY });
    this.detachPlayers = this.predict.attachAll("players", {
      mode: "lerp",
      fields: ["x", "y"],
      snap: 120,
    });
    this.inputHandle = this.room.input({ type: MoveInput, mode: "reliable" });

    const score = (x: number, color: string) =>
      new Label(this, x, 24, "", "button", color)
        .setBackgroundColor("#0a0b1c")
        .setPadding(14, 8)
        .setDepth(20);
    this.scoreLabelBlue = score(376, COLORS.secondary);
    this.scoreLabelGold = score(904, COLORS.gold);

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
      this.touchControls?.destroy();
      this.touchControls = undefined;
      this.room.onStateChange.remove(stateHandler);
      this.detachPlayers?.();
      this.detachPlayers = undefined;
      this.predict.dispose();
      this.children.removeAll(true);
      this.playerDisplays.clear();
      this.resourceDisplays.clear();
      this.world = undefined;
      this.me = undefined;
    });
  }

  update(time: number) {
    if (this.room.state.phase === "gameover") return;

    this.ensurePrediction();
    this.pumpInput(time);
    this.renderPlayers();
    this.updateCarriedResources();
  }

  private ensurePrediction() {
    const localPlayer = this.room.state.players.get(this.room.sessionId);
    const canPredict =
      this.room.state.phase === "playing" && !!localPlayer?.alive && !localPlayer.pending;

    // Crossing between dead and alive (or pending and confirmed) starts a fresh
    // life: drop queued inputs and reseed the reconciler so frames from the
    // previous life are neither replayed nor rendered.
    if (canPredict !== this.predicting) {
      this.me?.reset();
      this.inputHandle.reset();
      this.localWasDashing = false;
    }

    this.predicting = canPredict;
    if (!canPredict || !localPlayer || this.me) return;

    const role = decodeRole(localPlayer.role);
    const body = createBody(this.room.sessionId, localPlayer.x, localPlayer.y, role);
    readPlayerIntoBody(localPlayer, body);
    const world = { body };
    this.world = world;

    this.me = this.predict.sim({
      input: this.inputHandle,
      world,
      step: (ctx, w, cmd) => stepBody(w.body, this.map, cmd, ctx.dt),
      // The server schema is the restore point: copy every physics field
      // before replaying the inputs the server has not acked yet.
      adopt: (w) => readPlayerIntoBody(localPlayer, w.body),
      pose: (w) => ({ x: w.body.x, y: w.body.y }),
      smoothMs: 65,
    });
  }

  private pumpInput(now: number) {
    // tick() also drives reconciliation and passive interpolation; it returns
    // the number of fixed input steps due this frame.
    const steps = this.predict.tick(now);
    if (!this.predicting || !this.me || !this.world) {
      // Drain touch tap latches while dead/pending so they don't fire on respawn.
      this.touchControls?.getState();
      return;
    }

    for (let i = 0; i < steps; i++) {
      const input = this.inputManager.getState();
      const data = this.inputHandle.data;
      data.left = input.left;
      data.right = input.right;
      data.jump = input.jump;
      data.attack = input.attack;
      this.inputHandle.send();

      // Only fires the dash anim once applyInput actually accepted the dash
      // (cooldown respected) -- matches what remote players see via attackSeq.
      const dashing = this.world.body.dashTimer > 0;
      if (dashing && !this.localWasDashing) this.playLocalAttack();
      if (this.localWasDashing && this.world.body.onGround) {
        // Snap out of the extended blade pose before the next server patch.
        const display = this.playerDisplays.get(this.room.sessionId);
        if (display?.wasAttacking) {
          display.wasAttacking = false;
          display.sprite.play(animationKey(display.role, display.team, "idle"));
        }
      }
      this.localWasDashing = dashing;
    }
  }

  private playLocalAttack() {
    const display = this.playerDisplays.get(this.room.sessionId);
    if (!display) return;
    const attackKey = animationKey(display.role, display.team, "attack");
    display.wasAttacking = true;
    if (!display.sprite.anims.isPlaying || display.sprite.anims.currentAnim?.key !== attackKey) {
      display.sprite.play(attackKey);
    }
  }

  private renderPlayers() {
    for (const [sessionId, display] of this.playerDisplays) {
      let x: number;
      let y: number;

      if (sessionId === this.room.sessionId && this.predicting && this.world) {
        x = this.me ? this.me.value("x") : this.world.body.x;
        y = this.me ? this.me.value("y") : this.world.body.y;
      } else {
        const player = this.room.state.players.get(sessionId);
        if (!player) continue;
        x = this.predict.value(player, "x");
        y = this.predict.value(player, "y");
      }

      display.sprite.x = x + display.offsetX;
      display.sprite.y = y + display.offsetY;

      const showHitboxes = getSettings().showHitboxes;
      if (showHitboxes) {
        display.hitbox.setVisible(true);
        display.hitbox.x = x;
        display.hitbox.y = y;
      } else {
        display.hitbox.setVisible(false);
      }

      const showAttackHitboxes = getSettings().showAttackHitboxes;
      if (showAttackHitboxes && display.wasAttacking) {
        // The dash-attack's hitbox is a blade zone below the body's feet,
        // not the body itself -- see MatchEngine.checkDashHits.
        const roleCfg = ROLE_CONFIG[decodeRole(display.role)];
        display.attackHitbox.setPosition(x, y + roleCfg.hitboxH);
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
        display = this.createPlayerDisplay(
          player.team,
          player.role,
          player.hitSeq,
          player.attackSeq,
          player.x,
        );
        this.playerDisplays.set(sessionId, display);
      }

      const isLocal = sessionId === this.room.sessionId;

      if (isLocal) {
        if (getSettings().showServerGhost) {
          display.serverGhost.setVisible(true);
          display.serverGhost.x = player.x;
          display.serverGhost.y = player.y;
        } else {
          display.serverGhost.setVisible(false);
        }
      }

      const role = player.role;
      const roleCfg = ROLE_CONFIG[decodeRole(role)];

      display.serverGhost.setSize(roleCfg.hitboxW, roleCfg.hitboxH);

      const alive = player.alive;

      const attackKey = animationKey(role, player.team, "attack");
      const deathKey = animationKey(role, player.team, "death");

      // Track server event sequences in both branches so a death never leaves a stale
      // counter that would fire a spurious flash/attack on respawn.
      const hitChanged = player.hitSeq !== display.lastHitSeq;
      const attackChanged = player.attackSeq !== display.lastAttackSeq;
      display.lastHitSeq = player.hitSeq;
      display.lastAttackSeq = player.attackSeq;

      const predictedLocal = isLocal && this.predicting && this.world ? this.world.body : null;
      const animX = predictedLocal ? predictedLocal.x : player.x;

      const landed = predictedLocal?.onGround ?? player.onGround;
      const decision = decideAnimation({
        alive,
        wasAlive: display.wasAlive,
        isLocal,
        wasAttacking: display.wasAttacking && !landed,
        hitChanged,
        attackChanged: attackChanged && !landed,
        local: predictedLocal
          ? {
              onGround: predictedLocal.onGround,
              vx: predictedLocal.vx,
              facingRight: predictedLocal.facingRight,
            }
          : null,
        dx: animX - display.lastX,
        vy: predictedLocal ? predictedLocal.vy : player.vy,
        previousFacingRight: display.lastFacingRight,
      });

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
        this.time.delayedCall(80, () => {
          if (display.sprite.active) display.sprite.clearTint();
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
          // trigger tick (locally in pumpInput, remotely via attackSeq above) and
          // is still playing here. It only fires as a resync fallback (e.g. display just
          // got created mid-swing).
          if (decision.action.force || currentKey !== attackKey) display.sprite.play(attackKey);
          break;
        case "movement":
          if (role === "worker" && decision.action.key === "air") {
            // Match the takeoff, apex and fall to the actual jump arc.
            const vy = predictedLocal?.vy ?? player.vy;
            display.sprite
              .stop()
              .setTexture(`worker-${player.team}-air`, vy < -120 ? 0 : vy > 120 ? 2 : 1);
          } else {
            display.sprite.play(animationKey(role, player.team, decision.action.key), true);
          }
          break;
      }

      display.lastX = animX;
      const finalKey = display.sprite.anims.currentAnim?.key;
      const isAttackActive = finalKey === attackKey && display.sprite.anims.isPlaying;
      display.wasAttacking = decision.wasAttacking && isAttackActive;
      display.wasAlive = alive;
    });

    for (const [sessionId, display] of this.playerDisplays) {
      if (!activeIds.has(sessionId)) {
        this.tweens.killTweensOf(display.sprite);
        display.sprite.destroy();
        display.serverGhost.destroy();
        display.hitbox.destroy();
        display.attackHitbox.destroy();
        this.playerDisplays.delete(sessionId);
      }
    }
  }

  private createPlayerDisplay(
    team: string,
    role: string,
    hitSeq: number,
    attackSeq: number,
    x: number,
  ): PlayerDisplay {
    const sKey = `${role}-${team}-idle`;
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
      serverGhost,
      hitbox,
      attackHitbox,
      lastX: x,
      role,
      team,
      wasAttacking: false,
      wasAlive: true,
      lastHitSeq: hitSeq,
      lastAttackSeq: attackSeq,
      lastFacingRight: true,
      offsetX,
      offsetY,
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

      // Mirrors the server's carrierBody.x + width/2, carrierBody.y - 10 (MatchEngine.updateResources),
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
      `BLUE   ${state.blueScore}/${KING_KILLS_TO_WIN} kills   ${state.blueResources}/${RESOURCE_WIN_SCORE} crystals`,
    );
    this.scoreLabelGold?.setText(
      `GOLD   ${state.goldScore}/${KING_KILLS_TO_WIN} kills   ${state.goldResources}/${RESOURCE_WIN_SCORE} crystals`,
    );
  }

  private showGameOver(winner: string) {
    if (this.gameOverOverlay) return;
    this.touchControls?.setVisible(false);

    const cx = this.scale.width / 2;
    const cy = this.scale.height / 2;

    this.add.rectangle(cx, cy, this.scale.width, this.scale.height, 0x080a18, 0.8).setDepth(28);
    const panel = new Panel(this, cx, cy, 652, 448).setDepth(30);
    const color = winner === "blue" ? COLORS.secondary : COLORS.gold;
    const condition =
      this.room.state.winCondition === "economic" ? "ECONOMIC VICTORY" : "MILITARY VICTORY";
    panel.add([
      new Label(this, 0, -170, condition, "body", COLORS.muted),
      this.add.image(0, -60, `king-${winner}-idle`).setScale(2),
      new Label(this, 0, 64, `${winner.toUpperCase()} WINS!`, "title", color),
      new Button(this, 0, 148, "BACK TO LOBBY", {
        selected: true,
        width: 280,
        height: 56,
        onClick: () => this.scene.start("LobbyScene", { room: this.room }),
      }),
    ]);
    this.gameOverOverlay = panel;
  }
}
