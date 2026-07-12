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
  createTestMap,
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

function isValidRole(role: unknown): role is "king" | "soldier" {
  return role === "king" || role === "soldier";
}

function countKings(state: GameRoomState, team: string, aliveOnly: boolean): number {
  let count = 0;
  state.players.forEach((p) => {
    if (p.team === team && p.role === "king" && (!aliveOnly || p.alive)) count++;
  });
  return count;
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
    this.map = createTestMap();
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

    this.onMessage("selectRole", (client, message) => {
      if (this.state.phase !== "lobby") return;
      const role = (message as Record<string, unknown>).role;
      if (!isValidRole(role)) return;

      const team = this.getPlayerTeam(client.sessionId);
      if (!team) return;

      const kings = countKings(this.state, team, true);
      if (role === "king" && kings >= 1) return;

      const player = this.state.players.get(client.sessionId);
      if (!player) return;

      player.role = role;
      if (role === "king") {
        player.hp = 10;
        player.maxHp = 10;
      } else {
        player.hp = 3;
        player.maxHp = 3;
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
  }

  onJoin(client: Client) {
    const team = this.blueTeamCount <= this.goldTeamCount ? "blue" : "gold";
    if (team === "blue") this.blueTeamCount++;
    else this.goldTeamCount++;

    if (this.state.phase !== "lobby") {
      this.blueTeamCount--;
      this.goldTeamCount--;
      return;
    }

    const spawnX = team === "blue" ? 100 : 1100;
    const spawnY = 400;

    const player = new PlayerSchema();
    player.id = client.sessionId;
    player.team = team;
    player.role = "soldier";
    player.x = spawnX;
    player.y = spawnY;
    player.hp = 3;
    player.maxHp = 3;

    this.state.players.set(client.sessionId, player);

    const body = createBody(client.sessionId, spawnX, spawnY, "soldier");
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
        this.checkReadyToStart();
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

  private checkReadyToStart() {
    let blueReady = 0;
    let goldReady = 0;

    this.state.players.forEach((p) => {
      if (!p.ready) return;
      if (p.team === "blue") blueReady++;
      else if (p.team === "gold") goldReady++;
    });

    if (blueReady > 0 && goldReady > 0) {
      this.state.phase = "countdown";
      this.countdownMs = COUNTDOWN_DURATION * 1000;
      this.state.countdown = COUNTDOWN_DURATION;
      this.updateMetadata();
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

      body.hp = player.role === "king" ? 10 : 3;
      body.maxHp = body.hp;
      body.moveSpeed = player.role === "king" ? 200 : 300;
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
        if (target.hp <= 0) {
          target.respawnTimer = RESPAWN_TIME;
          this.checkVictory();
        }
      }
    }
  }

  private checkVictory() {
    let blueKingAlive = false;
    let goldKingAlive = false;

    this.state.players.forEach((p) => {
      if (p.role !== "king" || !p.alive) return;
      if (p.team === "blue") blueKingAlive = true;
      if (p.team === "gold") goldKingAlive = true;
    });

    if (!blueKingAlive) {
      this.state.winner = "gold";
      this.state.phase = "gameover";
      this.gameoverMs = 5000;
      this.updateMetadata();
    } else if (!goldKingAlive) {
      this.state.winner = "blue";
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
    this.updateMetadata();

    this.state.players.forEach((player) => {
      player.ready = false;
      player.alive = true;
      player.hp = player.role === "king" ? 10 : 3;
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
