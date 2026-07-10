import { Room, Client } from "@colyseus/core";
import { GameRoomState, PlayerSchema, ATTACK_RANGE, ATTACK_COOLDOWN, RESPAWN_TIME, COUNTDOWN_DURATION } from "@slayer-king/shared";
import { createTestMap, type MapData } from "../map/MapData";
import { createBody, applyInput, stepPhysics, type EntityBody } from "../physics/Physics";

interface StoredInput {
  left: boolean;
  right: boolean;
  jump: boolean;
  attack: boolean;
}

function isValidInput(msg: unknown): msg is StoredInput {
  return (
    typeof msg === "object" &&
    msg !== null &&
    typeof (msg as Record<string, unknown>).left === "boolean" &&
    typeof (msg as Record<string, unknown>).right === "boolean" &&
    typeof (msg as Record<string, unknown>).jump === "boolean" &&
    typeof (msg as Record<string, unknown>).attack === "boolean"
  );
}

function isValidRole(role: unknown): role is "king" | "worker" {
  return role === "king" || role === "worker";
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
  private inputs = new Map<string, StoredInput>();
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
    this.setSimulationInterval((dt) => this.gameLoop(dt), 1000 / 60);

    this.onMessage("input", (client, message) => {
      if (!isValidInput(message)) return;
      this.inputs.set(client.sessionId, message);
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
    player.role = "worker";
    player.x = spawnX;
    player.y = spawnY;
    player.hp = 3;
    player.maxHp = 3;

    this.state.players.set(client.sessionId, player);

    const body = createBody(client.sessionId, spawnX, spawnY, "worker");
    this.bodies.set(client.sessionId, body);

    this.inputs.set(client.sessionId, { left: false, right: false, jump: false, attack: false });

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
      case "playing":
        this.updateGameplay(dtMs);
        break;
      case "gameover":
        this.updateGameover(dtMs);
        break;
    }
  }

  private checkReadyToStart() {
    let blueReady = 0;
    let goldReady = 0;
    let blueKing = false;
    let goldKing = false;

    this.state.players.forEach((p) => {
      if (!p.ready) return;
      if (p.team === "blue") { blueReady++; if (p.role === "king") blueKing = true; }
      else if (p.team === "gold") { goldReady++; if (p.role === "king") goldKing = true; }
    });

    if (blueReady > 0 && goldReady > 0 && blueKing && goldKing) {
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

    let blueKings = 0;
    let goldKings = 0;

    this.state.players.forEach((player) => {
      if (player.role === "king") {
        if (player.team === "blue") blueKings++;
        else if (player.team === "gold") goldKings++;
      }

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

    if (blueKings === 0 || goldKings === 0) {
      this.resetToLobby();
    }
  }

  private updateGameplay(dtMs: number) {
    const dt = dtMs / 1000;

    for (const [sessionId, input] of this.inputs) {
      const body = this.bodies.get(sessionId);
      if (!body) continue;

      if (body.respawnTimer > 0) {
        body.respawnTimer -= dtMs;
        if (body.respawnTimer <= 0) {
          this.respawnPlayer(sessionId);
        }
        continue;
      }

      if (body.attackCooldown > 0) {
        body.attackCooldown -= dtMs;
      }

      if (input.attack && body.attackCooldown <= 0) {
        this.performAttack(sessionId);
        body.attackCooldown = ATTACK_COOLDOWN;
      }

      applyInput(body, input);
      stepPhysics(body, this.map, dt);

      const player = this.state.players.get(sessionId);
      if (player) {
        player.x = body.x;
        player.y = body.y;
        player.hp = body.hp;
        player.alive = body.hp > 0;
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
