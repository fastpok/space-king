import { Room, Client } from "@colyseus/core";
import {
  GameRoomState,
  PlayerSchema,
  ResourceSchema,
  RESPAWN_TIME,
  COUNTDOWN_DURATION,
  SNAPSHOT_RATE,
  TICK_RATE,
  KING_KILLS_TO_WIN,
  RESOURCE_WIN_SCORE,
  RESOURCE_PICKUP_RADIUS,
  ATTACK_HITBOX_REACH,
  BASE_ZONE_HEIGHT,
  FLOOR_TOP_Y,
  BASE_ZONE_WIDTH,
  MAP_WIDTH,
  MAP_HEIGHT,
  LEVEL_MAP_DATA,
  ROLE_CONFIG,
  isRoleKey,
  decodeRole,
  createBody,
  stepBody,
  type MapData,
  type EntityBody,
  type RoleKey,
} from "@slayer-king/shared";

interface StoredInput {
  seq: number;
  left: boolean;
  right: boolean;
  jump: boolean;
  attack: boolean;
}

// Everything the room tracks for one connected player, keyed by sessionId in
// the single `sessions` map below. Created once in onJoin, destroyed once in
// onLeave -- no field here can exist without the others, unlike the five
// separately-maintained parallel maps this replaced.
interface PlayerSession {
  body: EntityBody;
  inputQueue: StoredInput[];
  lastInput: StoredInput | null;
  // Targets already hit by the current dash, so one dash can't multi-hit the
  // same target across ticks. Cleared (not reallocated) each time a new dash
  // starts -- see updateGameplay.
  dashHits: Set<string>;
  wasDashing: boolean;
}

function createPlayerSession(body: EntityBody): PlayerSession {
  return { body, inputQueue: [], lastInput: null, dashHits: new Set(), wasDashing: false };
}

const MAX_CATCHUP_MS = 250;

// Fixed, symmetric spawn points: floor center, open-air center above the top
// platform tier (flight-only), and one mirrored pair on the lower platforms
// near each team's side. Recomputed for the 1280x720 map (see map.ts).
const RESOURCE_SPAWNS: { x: number; y: number }[] = [
  { x: 640, y: 632 },
  { x: 640, y: 232 },
  { x: 240, y: 504 },
  { x: 1040, y: 504 },
];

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
  private sessions = new Map<string, PlayerSession>();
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
    this.resetResources();
    this.updateMetadata();
    this.setSimulationInterval((dt) => this.gameLoop(dt), TICK_RATE * 1000);
    this.setPatchRate(SNAPSHOT_RATE);

    this.onMessage("input", (client, message) => {
      if (!isValidInput(message)) return;
      const session = this.sessions.get(client.sessionId);
      if (session) {
        session.inputQueue.push(message);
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

    this.onMessage("selectRole", (client, message) => {
      const player = this.state.players.get(client.sessionId);
      if (!player) return;
      // Lobby-phase players pick freely; a late joiner (pending) still gets
      // to pick even though the room itself has moved past "lobby" -- they
      // haven't entered the match yet (see "confirmJoin").
      if (this.state.phase !== "lobby" && !player.pending) return;

      const role = (message as Record<string, unknown>).role;
      if (typeof role !== "string" || !isRoleKey(role)) return;

      if (role === "king") {
        let teamHasKing = false;
        this.state.players.forEach((p) => {
          if (p.id !== client.sessionId && p.team === player.team && p.role === "king") {
            teamHasKing = true;
          }
        });
        if (teamHasKing) return;
      }

      player.role = role;
    });

    this.onMessage("selectTeam", (client, message) => {
      const player = this.state.players.get(client.sessionId);
      if (!player) return;
      if (this.state.phase !== "lobby" && !player.pending) return;

      const team = (message as Record<string, unknown>).team;
      if (team !== "blue" && team !== "gold") return;
      if (player.team === team) return;

      if (player.team === "blue") this.blueTeamCount--;
      else if (player.team === "gold") this.goldTeamCount--;
      if (team === "blue") this.blueTeamCount++;
      else this.goldTeamCount++;

      player.team = team;

      // Same one-king-per-team rule as selectRole: switching into a team
      // that already has a king demotes the switcher rather than allowing
      // two kings on one side.
      if (player.role === "king") {
        let teamHasKing = false;
        this.state.players.forEach((p) => {
          if (p.id !== client.sessionId && p.team === team && p.role === "king") {
            teamHasKing = true;
          }
        });
        if (teamHasKing) player.role = "soldier";
      }

      const body = this.sessions.get(client.sessionId)?.body;
      if (body) {
        body.spawnX = team === "blue" ? 60 : MAP_WIDTH - 60;
        body.spawnY = MAP_HEIGHT / 2;
      }
    });

    // Late joiner locking in the team/role they picked in the lobby-style
    // screen the client still shows them post-lobby. Spawns their body/
    // session now -- they were excluded from the simulation until this.
    this.onMessage("confirmJoin", (client) => {
      const player = this.state.players.get(client.sessionId);
      if (!player || !player.pending) return;

      player.pending = false;
      const spawnX = player.team === "blue" ? 60 : MAP_WIDTH - 60;
      const spawnY = MAP_HEIGHT / 2;
      player.x = spawnX;
      player.y = spawnY;

      this.spawnSession(client.sessionId, spawnX, spawnY, decodeRole(player.role));
      const body = this.sessions.get(client.sessionId)!.body;
      player.hp = body.hp;
      player.maxHp = body.maxHp;
      player.alive = true;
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
    player.hp = ROLE_CONFIG.soldier.hp;
    player.maxHp = ROLE_CONFIG.soldier.hp;
    // A late joiner (room already past the lobby) sits out of the
    // simulation -- no body/session -- until they pick a team/role and send
    // "confirmJoin" (see that handler). A lobby-phase joiner spawns in right
    // away, same as before.
    player.pending = this.state.phase !== "lobby";
    // `alive` defaults true, which would make the client's own local-
    // prediction (gated on phase "playing" + localPlayer.alive) kick in
    // immediately -- before this player has a body/session to predict
    // against, freezing them as the server position never advances. Keep
    // them marked not-alive until confirmJoin actually spawns them in.
    if (player.pending) player.alive = false;

    this.state.players.set(client.sessionId, player);

    if (!player.pending) {
      this.spawnSession(client.sessionId, spawnX, spawnY, "soldier");
    }

    this.updateMetadata();
  }

  private spawnSession(sessionId: string, x: number, y: number, role: RoleKey) {
    const body = createBody(sessionId, x, y, role);
    this.sessions.set(sessionId, createPlayerSession(body));
  }

  onLeave(client: Client) {
    const player = this.state.players.get(client.sessionId);
    if (player) {
      if (player.team === "blue") this.blueTeamCount--;
      else this.goldTeamCount--;
      this.state.players.delete(client.sessionId);
    }
    this.sessions.delete(client.sessionId);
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
      const body = this.sessions.get(player.id)?.body;
      if (!body) return;

      const role = decodeRole(player.role);
      const cfg = ROLE_CONFIG[role];

      body.role = role;
      body.hp = cfg.hp;
      body.maxHp = body.hp;
      body.moveSpeed = cfg.moveSpeed;
      body.width = cfg.hitboxW;
      body.height = cfg.hitboxH;
      body.damage = cfg.damage;
      body.respawnTimer = 0;
      body.attackCooldown = 0;
      body.dashTimer = 0;

      player.hp = body.hp;
      player.maxHp = body.maxHp;
      player.alive = true;

      player.x = body.spawnX;
      player.y = body.spawnY;
      body.x = body.spawnX;
      body.y = body.spawnY;
      body.vx = 0;
      body.vy = 0;
      player.carrying = false;
    });

    this.state.blueResources = 0;
    this.state.goldResources = 0;
    this.resetResources();
  }

  private resetResources() {
    RESOURCE_SPAWNS.forEach((spawn, i) => {
      const id = `resource-${i}`;
      let resource = this.state.resources.get(id);
      if (!resource) {
        resource = new ResourceSchema();
        resource.id = id;
        this.state.resources.set(id, resource);
      }
      resource.x = spawn.x;
      resource.y = spawn.y;
      resource.active = true;
      resource.carriedBy = "";
    });
  }

  private updateGameplay(dt: number) {
    for (const [sessionId, session] of this.sessions) {
      const body = session.body;

      if (body.respawnTimer > 0) {
        body.respawnTimer -= dt * 1000;
        if (body.respawnTimer <= 0) {
          this.respawnPlayer(sessionId);
        }
        continue;
      }

      const dequeued = session.inputQueue.length > 0 ? session.inputQueue.shift()! : null;
      if (dequeued) session.lastInput = dequeued;

      stepBody(body, this.map, dequeued ?? session.lastInput, dt);

      const isDashing = body.dashTimer > 0;
      if (isDashing && !session.wasDashing) {
        session.dashHits.clear();
        const player = this.state.players.get(sessionId);
        if (player) {
          player.attackSeq++;
        }
      }
      session.wasDashing = isDashing;
      if (isDashing) {
        this.checkDashHits(sessionId, session);
      }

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

    this.updateResources();
  }

  private updateResources() {
    this.state.resources.forEach((resource) => {
      if (resource.carriedBy) {
        const carrierBody = this.sessions.get(resource.carriedBy)?.body;
        const carrierPlayer = this.state.players.get(resource.carriedBy);

        if (!carrierBody || !carrierPlayer || carrierPlayer.hp <= 0) {
          // Dropped by a killed/disconnected carrier -- stays exactly where
          // it fell, active and uncarried, so the pickup check below can
          // pick it back up immediately. No respawn, no teleport to spawn.
          if (carrierPlayer) carrierPlayer.carrying = false;
          resource.carriedBy = "";
          return;
        }

        resource.x = carrierBody.x + carrierBody.width / 2;
        resource.y = carrierBody.y - 10;

        // Must actually touch the base marker, not just be anywhere above
        // its x-range -- AABB overlap against the marker's footprint.
        const inBaseX = carrierPlayer.team === "blue"
          ? carrierBody.x < BASE_ZONE_WIDTH
          : carrierBody.x + carrierBody.width > MAP_WIDTH - BASE_ZONE_WIDTH;
        const inBaseY = carrierBody.y + carrierBody.height > FLOOR_TOP_Y - BASE_ZONE_HEIGHT
          && carrierBody.y < FLOOR_TOP_Y;
        const inBase = inBaseX && inBaseY;

        if (inBase) {
          if (carrierPlayer.team === "blue") this.state.blueResources++;
          else this.state.goldResources++;

          // Delivered resources don't respawn -- gone for the rest of the
          // match, out of the fixed RESOURCE_COUNT pool.
          carrierPlayer.carrying = false;
          resource.carriedBy = "";
          resource.active = false;
          this.checkVictory();
        }
        return;
      }

      if (!resource.active) return;

      this.sessions.forEach(({ body }, sessionId) => {
        if (resource.carriedBy) return;
        if (!ROLE_CONFIG[body.role].canCarry || body.hp <= 0) return;

        const player = this.state.players.get(sessionId);
        if (!player || player.carrying) return;

        const dx = body.x + body.width / 2 - resource.x;
        const dy = body.y + body.height / 2 - resource.y;
        if (dx * dx + dy * dy <= RESOURCE_PICKUP_RADIUS * RESOURCE_PICKUP_RADIUS) {
          resource.carriedBy = sessionId;
          player.carrying = true;
        }
      });
    });
  }

  private checkDashHits(attackerSessionId: string, attackerSession: PlayerSession) {
    const attacker = attackerSession.body;
    if (attacker.hp <= 0) return;

    const attackerTeam = this.getPlayerTeam(attackerSessionId);
    if (!attackerTeam) return;

    const hits = attackerSession.dashHits;

    // The blade's hit zone: a rect below the attacker's feet, not the body
    // itself -- matches the "sword thrust below the character" attack pose.
    const hitboxX = attacker.x;
    const hitboxY = attacker.y + attacker.height;
    const hitboxW = attacker.width;
    const hitboxH = ATTACK_HITBOX_REACH;

    for (const [sessionId, { body: target }] of this.sessions) {
      if (sessionId === attackerSessionId) continue;
      if (target.hp <= 0) continue;
      if (hits.has(sessionId)) continue;

      const targetTeam = this.getPlayerTeam(sessionId);
      if (!targetTeam || targetTeam === attackerTeam) continue;

      const overlaps =
        hitboxX < target.x + target.width &&
        hitboxX + hitboxW > target.x &&
        hitboxY < target.y + target.height &&
        hitboxY + hitboxH > target.y;
      if (!overlaps) continue;

      hits.add(sessionId);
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

        if (targetPlayer?.role === "king") {
          if (attackerTeam === "blue") this.state.blueScore++;
          else this.state.goldScore++;
          this.checkVictory();
        }
      }
    }
  }

  private checkVictory() {
    let winner: string | null = null;
    let condition: "military" | "economic" | null = null;

    if (this.state.blueScore >= KING_KILLS_TO_WIN) {
      winner = "blue";
      condition = "military";
    } else if (this.state.goldScore >= KING_KILLS_TO_WIN) {
      winner = "gold";
      condition = "military";
    } else if (this.state.blueResources >= RESOURCE_WIN_SCORE) {
      winner = "blue";
      condition = "economic";
    } else if (this.state.goldResources >= RESOURCE_WIN_SCORE) {
      winner = "gold";
      condition = "economic";
    }

    if (winner && condition) {
      this.state.winner = winner;
      this.state.winCondition = condition;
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
    this.state.winCondition = "";
    this.state.countdown = 0;
    this.state.blueScore = 0;
    this.state.goldScore = 0;
    this.state.blueResources = 0;
    this.state.goldResources = 0;
    this.resetResources();
    this.updateMetadata();

    this.state.players.forEach((player) => {
      const role = decodeRole(player.role);
      const cfg = ROLE_CONFIG[role];

      player.ready = false;
      player.alive = true;
      player.hp = cfg.hp;
      player.maxHp = cfg.hp;
      player.carrying = false;

      const session = this.sessions.get(player.id);
      if (session) {
        const body = session.body;
        body.x = body.spawnX;
        body.y = body.spawnY;
        body.vx = 0;
        body.vy = 0;
        body.hp = body.maxHp;
        body.respawnTimer = 0;
        body.attackCooldown = 0;
        body.dashTimer = 0;
        session.dashHits.clear();
        session.wasDashing = false;
        player.x = body.spawnX;
        player.y = body.spawnY;
      }
    });
  }

  private respawnPlayer(sessionId: string) {
    const body = this.sessions.get(sessionId)?.body;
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
