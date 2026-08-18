import { Room, Client } from "@colyseus/core";
import {
  GameRoomState,
  PlayerSchema,
  ATTACK_RANGE,
  ATTACK_COOLDOWN,
  RESPAWN_TIME,
  COUNTDOWN_DURATION,
  SNAPSHOT_RATE,
  TICK_RATE,
  SOLDIER_HP,
  SOLDIER_HITBOX_WIDTH,
  SOLDIER_HITBOX_HEIGHT,
  SOLDIER_SPEED,
  WIN_SCORE,
  MAP_WIDTH,
  MAP_HEIGHT,
  LEVEL_MAP_DATA,
  createBody,
  applyInput,
  stepPhysics,
  type MapData,
  type EntityBody,
} from "@slayer-king/shared";

interface StoredInput {
  seq: number;
  left: boolean;
  right: boolean;
  jump: boolean;
  attack: boolean;
}

interface InputEntry {
  queue: StoredInput[];
  lastInput: StoredInput | null;
}

const MAX_CATCHUP_MS = 250;

function isValidInput(msg: unknown): msg is StoredInput {
  return (
    typeof msg === "object" &&
    msg !== null &&
    typeof (msg as Record<string, unknown>).seq === "number" &&
    typeof (msg as Record<string, unknown>).left === "boolean" &&
    typeof (msg as Record<string, unknown>).right === "boolean" &&
    typeof (msg as Record<string, unknown>).jump === "boolean" &&
    typeof (msg as Record<string, unknown>).attack === "boolean"
  );
}

export class GameRoom extends Room<{ state: GameRoomState }> {
  private bodies = new Map<string, EntityBody>();
  private inputs = new Map<string, InputEntry>();
  private gameAccumulator = 0;
  private blueTeamCount = 0;
  private goldTeamCount = 0;
  private map!: MapData;
  private countdownMs = 0;
  private gameoverMs = 0;

  onCreate() {
    this.state = new GameRoomState();
    this.map = LEVEL_MAP_DATA;
    this.maxClients = 8;
    this.updateMetadata();
    this.setSimulationInterval((dt) => this.gameLoop(dt), TICK_RATE * 1000);
    this.setPatchRate(SNAPSHOT_RATE);

    this.onMessage("input", (client, message) => {
      if (!isValidInput(message)) return;
      const entry = this.inputs.get(client.sessionId);
      if (entry) {
        entry.queue.push(message);
      }
    });

    this.onMessage("ready", (client, message) => {
      if (this.state.phase !== "lobby") return;
      const ready = (message as Record<string, unknown>).ready;
      if (typeof ready !== "boolean") return;

      const player = this.state.players.get(client.sessionId);
      if (!player) return;
      player.ready = ready;
    });

    this.onMessage("startGame", (client) => {
      if (this.state.phase !== "lobby") return;
      this.state.phase = "countdown";
      this.countdownMs = COUNTDOWN_DURATION * 1000;
      this.state.countdown = COUNTDOWN_DURATION;
      this.updateMetadata();
    });
  }

  onJoin(client: Client) {
    if (this.state.phase === "gameover") {
      throw new Error("Room is over, join rejected");
    }

    const team = this.blueTeamCount <= this.goldTeamCount ? "blue" : "gold";
    if (team === "blue") this.blueTeamCount++;
    else this.goldTeamCount++;

    const spawnX = team === "blue" ? 60 : MAP_WIDTH - 60;
    const spawnY = MAP_HEIGHT / 2;

    const player = new PlayerSchema();
    player.id = client.sessionId;
    player.team = team;
    player.role = "soldier";
    player.x = spawnX;
    player.y = spawnY;
    player.hp = SOLDIER_HP;
    player.maxHp = SOLDIER_HP;

    this.state.players.set(client.sessionId, player);

    const body = createBody(client.sessionId, spawnX, spawnY);
    this.bodies.set(client.sessionId, body);

    this.inputs.set(client.sessionId, {
      queue: [],
      lastInput: null,
    });

    this.updateMetadata();
  }

  onLeave(client: Client) {
    const player = this.state.players.get(client.sessionId);
    if (player) {
      if (player.team === "blue") this.blueTeamCount--;
      else this.goldTeamCount--;
      this.state.players.delete(client.sessionId);
    }
    this.bodies.delete(client.sessionId);
    this.inputs.delete(client.sessionId);
    this.updateMetadata();
  }

  private getPlayerTeam(sessionId: string): string | undefined {
    const player = this.state.players.get(sessionId);
    return player?.team;
  }

  private updateMetadata() {
    let count = 0;
    this.state.players.forEach(() => count++);
    this.setMetadata({ phase: this.state.phase, playerCount: count });
  }

  private gameLoop(dtMs: number) {
    switch (this.state.phase) {
      case "lobby":
        break;
      case "countdown":
        this.updateCountdown(dtMs);
        break;
      case "playing": {
        const clamped = Math.min(dtMs, MAX_CATCHUP_MS);
        this.gameAccumulator += clamped;
        const stepMs = TICK_RATE * 1000;
        while (this.gameAccumulator >= stepMs) {
          this.gameAccumulator -= stepMs;
          this.updateGameplay(stepMs / 1000);
        }
        break;
      }
      case "gameover":
        this.updateGameover(dtMs);
        break;
    }
  }

  private updateCountdown(dtMs: number) {
    this.countdownMs -= dtMs;
    this.state.countdown = Math.max(0, Math.ceil(this.countdownMs / 1000));

    if (this.countdownMs <= 0) {
      this.startGame();
    }
  }

  private startGame() {
    this.state.phase = "playing";
    this.state.countdown = 0;
    this.updateMetadata();

    this.state.players.forEach((player) => {
      const body = this.bodies.get(player.id);
      if (!body) return;

      body.hp = SOLDIER_HP;
      body.maxHp = body.hp;
      body.moveSpeed = SOLDIER_SPEED;
      body.width = SOLDIER_HITBOX_WIDTH;
      body.height = SOLDIER_HITBOX_HEIGHT;
      body.damage = 1;
      body.respawnTimer = 0;
      body.attackCooldown = 0;

      player.hp = body.hp;
      player.maxHp = body.maxHp;
      player.alive = true;

      player.x = body.spawnX;
      player.y = body.spawnY;
      body.x = body.spawnX;
      body.y = body.spawnY;
      body.vx = 0;
      body.vy = 0;
    });
  }

  private updateGameplay(dt: number) {
    for (const [sessionId, entry] of this.inputs) {
      const body = this.bodies.get(sessionId);
      if (!body) continue;

      if (body.respawnTimer > 0) {
        body.respawnTimer -= dt * 1000;
        if (body.respawnTimer <= 0) {
          this.respawnPlayer(sessionId);
        }
        continue;
      }

      if (body.attackCooldown > 0) {
        body.attackCooldown -= dt * 1000;
      }

      const dequeued = entry.queue.length > 0 ? entry.queue.shift()! : null;

      if (dequeued) {
        if (dequeued.attack && body.attackCooldown <= 0) {
          this.performAttack(sessionId);
          body.attackCooldown = ATTACK_COOLDOWN;
        }
        applyInput(body, dequeued);
        entry.lastInput = dequeued;
      } else if (entry.lastInput) {
        applyInput(body, entry.lastInput);
      }

      stepPhysics(body, this.map, dt);

      const player = this.state.players.get(sessionId);
      if (player) {
        player.x = body.x;
        player.y = body.y;
        player.hp = body.hp;
        player.alive = body.hp > 0;
        player.vy = body.vy;
        player.lastProcessedInputSeq = dequeued ? dequeued.seq : player.lastProcessedInputSeq;
      }
    }
  }

  private performAttack(attackerSessionId: string) {
    const attacker = this.bodies.get(attackerSessionId);
    if (!attacker || attacker.hp <= 0) return;

    const attackerPlayer = this.state.players.get(attackerSessionId);
    if (attackerPlayer) {
      attackerPlayer.attackSeq++;
      attackerPlayer.attackMoving = Math.abs(attacker.vx) > 0;
    }

    const attackX = attacker.facingRight
      ? attacker.x + attacker.width
      : attacker.x - ATTACK_RANGE;
    const attackW = ATTACK_RANGE;
    const attackH = attacker.height;
    const attackY = attacker.y;

    for (const [sessionId, target] of this.bodies) {
      if (sessionId === attackerSessionId) continue;
      if (target.hp <= 0) continue;

      const attackerTeam = this.getPlayerTeam(attackerSessionId);
      const targetTeam = this.getPlayerTeam(sessionId);
      if (!attackerTeam || !targetTeam || attackerTeam === targetTeam) continue;

      if (
        attackX < target.x + target.width &&
        attackX + attackW > target.x &&
        attackY < target.y + target.height &&
        attackY + attackH > target.y
      ) {
        target.hp -= attacker.damage;

        const targetPlayer = this.state.players.get(sessionId);
        if (targetPlayer) targetPlayer.hitSeq++;

        if (target.hp <= 0) {
          target.respawnTimer = RESPAWN_TIME;
          target.vx = 0;
          target.vy = 0;

          if (targetPlayer) {
            targetPlayer.hp = 0;
            targetPlayer.alive = false;
          }

          if (attackerTeam === "blue") this.state.blueScore++;
          else this.state.goldScore++;
          this.checkVictory();
        }
      }
    }
  }

  private checkVictory() {
    if (this.state.blueScore >= WIN_SCORE) {
      this.state.winner = "blue";
      this.state.phase = "gameover";
      this.gameoverMs = 5000;
      this.updateMetadata();
    } else if (this.state.goldScore >= WIN_SCORE) {
      this.state.winner = "gold";
      this.state.phase = "gameover";
      this.gameoverMs = 5000;
      this.updateMetadata();
    }
  }

  private updateGameover(dtMs: number) {
    this.gameoverMs -= dtMs;
    if (this.gameoverMs <= 0) {
      this.resetToLobby();
    }
  }

  private resetToLobby() {
    this.state.phase = "lobby";
    this.state.winner = "";
    this.state.countdown = 0;
    this.state.blueScore = 0;
    this.state.goldScore = 0;
    this.updateMetadata();

    this.state.players.forEach((player) => {
      player.ready = false;
      player.alive = true;
      player.hp = SOLDIER_HP;
      player.maxHp = player.hp;

      const body = this.bodies.get(player.id);
      if (body) {
        body.x = body.spawnX;
        body.y = body.spawnY;
        body.vx = 0;
        body.vy = 0;
        body.hp = body.maxHp;
        body.respawnTimer = 0;
        body.attackCooldown = 0;
        player.x = body.spawnX;
        player.y = body.spawnY;
      }
    });
  }

  private respawnPlayer(sessionId: string) {
    const body = this.bodies.get(sessionId);
    const player = this.state.players.get(sessionId);
    if (!body || !player) return;

    body.x = body.spawnX;
    body.y = body.spawnY;
    body.vx = 0;
    body.vy = 0;
    body.hp = body.maxHp;
    body.respawnTimer = 0;

    player.x = body.spawnX;
    player.y = body.spawnY;
    player.hp = body.hp;
    player.alive = true;
  }
}
