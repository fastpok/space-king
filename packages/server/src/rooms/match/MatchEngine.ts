import {
  applyRole,
  COUNTDOWN_DURATION,
  canStartDash,
  createBody,
  decodeRole,
  GameRoomState,
  getTeamBase,
  LEVEL_MAP_DATA,
  type MapData,
  type PhysicsInput,
  PlayerSchema,
  RESOURCE_SPAWNS,
  RESPAWN_TIME,
  ResourceSchema,
  ROLE_CONFIG,
  type RoleKey,
  resetBody,
  stepBody,
  type TeamKey,
  writeBodyToPlayer,
} from "@space-king/shared";
import { type CombatTarget, findDashHitTargets } from "./combat.js";
import { GAMEOVER_DURATION_MS, tickTimer } from "./phase.js";
import { isInPickupRange, isInsideTeamBase } from "./resources.js";
import { createPlayerSession, type PlayerSession } from "./session.js";
import { evaluateVictory } from "./victory.js";

export type MatchCommand =
  | { type: "ready"; ready: boolean }
  | { type: "selectRole"; role: RoleKey }
  | { type: "selectTeam"; team: TeamKey }
  | { type: "confirmJoin" }
  | { type: "startGame" };

export type NextInput = (sessionId: string) => PhysicsInput | null;

export interface MatchSnapshot {
  phase: string;
  playerCount: number;
}

// Headless authority for one match: owns players, sessions, team counts,
// phase timers and every rule transition. GameRoom mirrors its schema state to
// Colyseus clients and feeds it inputs; tests drive it directly without a room.
export class MatchEngine {
  readonly state = new GameRoomState();

  private sessions = new Map<string, PlayerSession>();
  private blueTeamCount = 0;
  private goldTeamCount = 0;
  private countdownMs = 0;
  private gameoverMs = 0;

  constructor(private readonly map: MapData = LEVEL_MAP_DATA) {
    this.resetResources();
  }

  addPlayer(sessionId: string): void {
    if (this.state.phase === "gameover") {
      throw new Error("Room is over, join rejected");
    }

    const team: TeamKey = this.blueTeamCount <= this.goldTeamCount ? "blue" : "gold";
    if (team === "blue") this.blueTeamCount++;
    else this.goldTeamCount++;

    const base = getTeamBase(team);
    const spawnX = base.spawnX;
    const spawnY = base.spawnY;

    const player = new PlayerSchema();
    player.id = sessionId;
    player.team = team;
    player.role = "soldier";
    player.x = spawnX;
    player.y = spawnY;
    player.hp = ROLE_CONFIG.soldier.hp;
    player.maxHp = ROLE_CONFIG.soldier.hp;
    // A late joiner (room already past the lobby) sits out of the
    // simulation -- no body/session -- until they pick a team/role and send
    // "confirmJoin". A lobby-phase joiner spawns in right away.
    player.pending = this.state.phase !== "lobby";
    // `alive` defaults true, which would make the client's own local
    // prediction (gated on phase "playing" + localPlayer.alive) kick in
    // immediately -- before this player has a body/session to predict
    // against. Keep them marked not-alive until confirmJoin spawns them in.
    if (player.pending) player.alive = false;

    this.state.players.set(sessionId, player);

    if (!player.pending) {
      this.spawnSession(sessionId, spawnX, spawnY, "soldier");
      writeBodyToPlayer(this.sessions.get(sessionId)!.body, player);
      player.alive = true;
    }
  }

  removePlayer(sessionId: string): void {
    const player = this.state.players.get(sessionId);
    if (player) {
      if (player.team === "blue") this.blueTeamCount--;
      else this.goldTeamCount--;
      this.state.players.delete(sessionId);
    }
    this.sessions.delete(sessionId);

    // A King who leaves a live match counts as a King death for the opposing
    // team; otherwise leaving with the King could deny the enemy military win.
    if (
      player &&
      this.state.phase === "playing" &&
      !player.pending &&
      player.role === "king" &&
      player.hp > 0
    ) {
      if (player.team === "blue") this.state.goldScore++;
      else this.state.blueScore++;
      this.checkVictory();
    }
  }

  command(sessionId: string, command: MatchCommand): void {
    const player = this.state.players.get(sessionId);

    switch (command.type) {
      case "ready":
        if (this.state.phase !== "lobby" || !player) return;
        player.ready = command.ready;
        return;

      case "selectRole": {
        if (!player) return;
        // Lobby-phase players pick freely; a late joiner (pending) still gets
        // to pick even though the room itself has moved past "lobby".
        if (this.state.phase !== "lobby" && !player.pending) return;

        if (command.role === "king") {
          let teamHasKing = false;
          this.state.players.forEach((p) => {
            if (p.id !== sessionId && p.team === player.team && p.role === "king") {
              teamHasKing = true;
            }
          });
          if (teamHasKing) return;
        }

        player.role = command.role;
        const session = this.sessions.get(sessionId);
        if (session) {
          applyRole(session.body, command.role);
          writeBodyToPlayer(session.body, player);
        }
        return;
      }

      case "selectTeam": {
        if (!player) return;
        if (this.state.phase !== "lobby" && !player.pending) return;
        if (player.team === command.team) return;

        const nextTeam = command.team;
        if (player.team === "blue") this.blueTeamCount--;
        else if (player.team === "gold") this.goldTeamCount--;
        if (nextTeam === "blue") this.blueTeamCount++;
        else this.goldTeamCount++;

        player.team = nextTeam;

        // Same one-king-per-team rule as selectRole: switching into a team
        // that already has a king demotes the switcher.
        let demoted = false;
        if (player.role === "king") {
          let teamHasKing = false;
          this.state.players.forEach((p) => {
            if (p.id !== sessionId && p.team === nextTeam && p.role === "king") {
              teamHasKing = true;
            }
          });
          if (teamHasKing) {
            player.role = "soldier";
            demoted = true;
          }
        }

        const session = this.sessions.get(sessionId);
        if (session) {
          const base = getTeamBase(nextTeam);
          session.body.spawnX = base.spawnX;
          session.body.spawnY = base.spawnY;
          if (demoted) applyRole(session.body, "soldier");
          writeBodyToPlayer(session.body, player);
        }
        return;
      }

      case "confirmJoin": {
        if (!player?.pending) return;
        player.pending = false;
        const base = getTeamBase(player.team);
        player.x = base.spawnX;
        player.y = base.spawnY;

        this.spawnSession(sessionId, base.spawnX, base.spawnY, decodeRole(player.role));
        writeBodyToPlayer(this.sessions.get(sessionId)!.body, player);
        player.alive = true;
        return;
      }

      case "startGame":
        if (!player || player.pending || this.state.phase !== "lobby") return;
        this.state.phase = "countdown";
        this.countdownMs = COUNTDOWN_DURATION * 1000;
        this.state.countdown = COUNTDOWN_DURATION;
        return;
    }
  }

  step(dtMs: number, nextInput: NextInput): void {
    switch (this.state.phase) {
      case "lobby":
        break;
      case "countdown":
        this.updateCountdown(dtMs);
        break;
      case "playing":
        this.updateGameplay(dtMs / 1000, nextInput);
        break;
      case "gameover":
        this.updateGameover(dtMs);
        break;
    }
  }

  snapshot(): MatchSnapshot {
    return { phase: this.state.phase, playerCount: this.state.players.size };
  }

  private spawnSession(sessionId: string, x: number, y: number, role: RoleKey) {
    const body = createBody(sessionId, x, y, role);
    this.sessions.set(sessionId, createPlayerSession(body));
  }

  private updateCountdown(dtMs: number) {
    const tick = tickTimer(this.countdownMs, dtMs);
    this.countdownMs = tick.remainingMs;
    this.state.countdown = Math.max(0, Math.ceil(this.countdownMs / 1000));

    if (tick.finished) {
      this.beginMatch();
    }
  }

  private beginMatch() {
    this.state.phase = "playing";
    this.state.countdown = 0;
    this.state.blueScore = 0;
    this.state.goldScore = 0;
    this.state.winner = "";
    this.state.winCondition = "";

    this.state.players.forEach((player) => {
      const body = this.sessions.get(player.id)?.body;
      if (!body) return;

      applyRole(body, decodeRole(player.role));
      resetBody(body);
      writeBodyToPlayer(body, player);
      player.alive = true;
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

  private updateGameplay(dt: number, nextInput: NextInput) {
    for (const [sessionId, session] of this.sessions) {
      const body = session.body;

      if (body.respawnTimer > 0) {
        // Consume (discard) inputs while dead so stale frames don't replay on
        // respawn.
        nextInput(sessionId);
        body.respawnTimer -= dt * 1000;
        const deadPlayer = this.state.players.get(sessionId);
        if (deadPlayer) writeBodyToPlayer(body, deadPlayer);
        if (body.respawnTimer <= 0) {
          this.respawnPlayer(sessionId);
        }
        continue;
      }

      const input = nextInput(sessionId);
      const dashStarted = canStartDash(body, input);
      const wasDashing = body.dashTimer > 0;
      stepBody(body, this.map, input, dt);

      // Include the final dash tick and a dash cancelled by landing on the
      // same tick it started.
      const isDashing = wasDashing || dashStarted;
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
        writeBodyToPlayer(body, player);
        player.alive = body.hp > 0;
      }

      if (this.state.phase !== "playing") break;
    }

    if (this.state.phase === "playing") this.updateResources();
  }

  private updateResources() {
    this.state.resources.forEach((resource) => {
      if (this.state.phase !== "playing") return;
      if (resource.carriedBy) {
        const carrierBody = this.sessions.get(resource.carriedBy)?.body;
        const carrierPlayer = this.state.players.get(resource.carriedBy);

        if (!carrierBody || !carrierPlayer || carrierPlayer.hp <= 0) {
          // Dropped by a killed/disconnected carrier -- stays exactly where
          // it fell, active and uncarried, so it can be picked up again on a
          // later tick. No respawn, no teleport to spawn.
          if (carrierPlayer) carrierPlayer.carrying = false;
          resource.carriedBy = "";
          return;
        }

        resource.x = carrierBody.x + carrierBody.width / 2;
        resource.y = carrierBody.y - 10;

        // Must actually touch the base marker, not just be anywhere above
        // its x-range -- AABB overlap against the marker's footprint.
        if (isInsideTeamBase(carrierBody, carrierPlayer.team)) {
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

        if (isInPickupRange(body, resource)) {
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

    const targets: CombatTarget[] = [];
    for (const [sessionId, { body }] of this.sessions) {
      const team = this.getPlayerTeam(sessionId);
      if (team) targets.push({ sessionId, body, team });
    }

    const hits = findDashHitTargets(
      attackerSessionId,
      attacker,
      attackerTeam,
      targets,
      attackerSession.dashHits,
    );

    for (const { sessionId, body: target } of hits) {
      attackerSession.dashHits.add(sessionId);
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
          if (this.state.phase !== "playing") return;
        }
      }
    }
  }

  private checkVictory() {
    if (this.state.phase !== "playing") return;
    const victory = evaluateVictory(
      this.state.blueScore,
      this.state.goldScore,
      this.state.blueResources,
      this.state.goldResources,
    );
    if (!victory) return;

    this.state.winner = victory.winner;
    this.state.winCondition = victory.condition;
    this.state.phase = "gameover";
    this.gameoverMs = GAMEOVER_DURATION_MS;
  }

  private updateGameover(dtMs: number) {
    const tick = tickTimer(this.gameoverMs, dtMs);
    this.gameoverMs = tick.remainingMs;
    if (tick.finished) {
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

    this.state.players.forEach((player) => {
      const role = decodeRole(player.role);
      const cfg = ROLE_CONFIG[role];

      // Pending late joiners who never confirmed become normal lobby players
      // when the round resets, so they have a body/session like everyone else.
      if (!this.sessions.has(player.id) && player.pending) {
        const base = getTeamBase(player.team);
        player.pending = false;
        player.x = base.spawnX;
        player.y = base.spawnY;
        this.spawnSession(player.id, base.spawnX, base.spawnY, role);
      }

      player.ready = false;
      player.carrying = false;
      player.hp = cfg.hp;
      player.maxHp = cfg.hp;

      const session = this.sessions.get(player.id);
      if (session) {
        const body = session.body;
        applyRole(body, role);
        resetBody(body);
        session.dashHits.clear();
        session.wasDashing = false;
        writeBodyToPlayer(body, player);
        player.alive = true;
      } else {
        player.alive = false;
      }
    });
  }

  private respawnPlayer(sessionId: string) {
    const session = this.sessions.get(sessionId);
    const body = session?.body;
    const player = this.state.players.get(sessionId);
    if (!body || !session || !player) return;

    session.dashHits.clear();
    session.wasDashing = false;
    resetBody(body);
    writeBodyToPlayer(body, player);
    player.alive = true;
  }

  private getPlayerTeam(sessionId: string): string | undefined {
    return this.state.players.get(sessionId)?.team;
  }
}
