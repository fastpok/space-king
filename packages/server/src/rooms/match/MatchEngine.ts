import {
  applyRole,
  COUNTDOWN_DURATION,
  canStartDash,
  createBody,
  decodeRole,
  type EntityBody,
  GameRoomState,
  getTeamSpawn,
  isRoleKey,
  LEVEL_MAP_DATA,
  type MapData,
  type PhysicsInput,
  PlayerSchema,
  RESOURCE_SPAWNS,
  RESPAWN_TIME,
  ResourceSchema,
  ROLE_CONFIG,
  ROOM_MAX_PLAYERS,
  type RoleKey,
  resetBody,
  stepBody,
  TEAM_FILL_TARGET,
  type TeamKey,
  writeBodyToPlayer,
} from "@space-king/shared";
import { BotDirector } from "./bots/director.js";
import { hasTeamKing, pickDeficitRole, type RosterEntry } from "./bots/roster.js";
import type { BotPlayerView, BotResourceView, BotWorld } from "./bots/types.js";
import { type CombatTarget, findDashHitTargets } from "./combat.js";
import { GAMEOVER_DURATION_MS, tickTimer } from "./phase.js";
import { isInPickupRange, isInsideTeamBase } from "./resources.js";
import { createPlayerSession, type PlayerSession } from "./session.js";
import { evaluateVictory } from "./victory.js";

export type BotTeamSelection = TeamKey | "all";

export interface MatchEngineOptions {
  // Headless simulation harnesses need full 4v4 bot matches without seating a
  // fake human host. Production rooms leave this off.
  simulation?: boolean;
}

export const SIMULATION_CONTROLLER = "__simulation__";

export type MatchCommand =
  | { type: "ready"; ready: boolean }
  | { type: "selectRole"; role: RoleKey }
  | { type: "selectTeam"; team: TeamKey }
  | { type: "confirmJoin" }
  | { type: "startGame" }
  | { type: "addBot"; team?: TeamKey; role?: RoleKey }
  | { type: "fillBots"; team?: BotTeamSelection }
  | { type: "removeBot"; botId: string }
  | { type: "clearBots"; team?: BotTeamSelection };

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
  private readonly bots = new BotDirector();
  private nextBotNumber = 1;
  private blueTeamCount = 0;
  private goldTeamCount = 0;
  private countdownMs = 0;
  private gameoverMs = 0;
  private gameplayTick = 0;

  constructor(
    private readonly map: MapData = LEVEL_MAP_DATA,
    private readonly options: MatchEngineOptions = {},
  ) {
    this.resetResources();
  }

  addPlayer(sessionId: string): void {
    if (this.state.phase === "gameover") {
      throw new Error("Room is over, join rejected");
    }
    if (this.state.players.has(sessionId)) return;

    if (this.state.players.size >= ROOM_MAX_PLAYERS) {
      if (!this.evictBotForHuman()) {
        throw new Error("Room is full, join rejected");
      }
    }

    const team = this.pickJoinTeam();
    if (!team) throw new Error("Room is full, join rejected");

    // A late joiner (room already past the lobby) sits out of the
    // simulation -- no body/session -- until they pick a team/role and send
    // "confirmJoin". A lobby-phase joiner spawns in right away.
    const pending = this.state.phase !== "lobby";
    this.createPlayer(sessionId, team, "soldier", false, pending);
  }

  removePlayer(sessionId: string, options: { awardKingKill?: boolean } = {}): void {
    const player = this.state.players.get(sessionId);
    if (player) {
      if (player.team === "blue") this.blueTeamCount--;
      else this.goldTeamCount--;
      this.state.players.delete(sessionId);
      if (player.isBot) this.bots.removeBot(sessionId);
    }
    this.sessions.delete(sessionId);

    // A King who leaves a live match counts as a King death for the opposing
    // team; otherwise leaving with the King could deny the enemy military win.
    // Bots evicted to make room for a human are exempt: joining a lobby must
    // not hand either side a free military point.
    if (
      options.awardKingKill !== false &&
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
          const spawn = this.teamSpawn(player.team, command.role);
          session.body.spawnX = spawn.x;
          session.body.spawnY = spawn.y;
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
        if (this.teamCount(nextTeam) >= TEAM_FILL_TARGET) return;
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
          const nextRole = demoted ? "soldier" : decodeRole(player.role);
          const spawn = this.teamSpawn(nextTeam, nextRole);
          session.body.spawnX = spawn.x;
          session.body.spawnY = spawn.y;
          if (demoted) applyRole(session.body, "soldier");
          writeBodyToPlayer(session.body, player);
        }
        return;
      }

      case "confirmJoin": {
        if (!player?.pending) return;
        player.pending = false;
        const role = decodeRole(player.role);
        const spawn = this.teamSpawn(player.team, role);
        player.x = spawn.x;
        player.y = spawn.y;

        this.spawnSession(sessionId, spawn.x, spawn.y, role);
        writeBodyToPlayer(this.sessions.get(sessionId)!.body, player);
        player.alive = true;
        return;
      }

      case "startGame":
        if (this.state.phase !== "lobby") return;
        if (!(this.options.simulation && sessionId === SIMULATION_CONTROLLER)) {
          if (!player || player.pending) return;
        }
        this.state.phase = "countdown";
        this.countdownMs = COUNTDOWN_DURATION * 1000;
        this.state.countdown = COUNTDOWN_DURATION;
        return;

      case "addBot": {
        if (!this.canManageBots(sessionId)) return;
        if (command.role !== undefined && !isRoleKey(command.role)) return;
        if (command.team !== undefined && !isTeamKey(command.team)) return;
        const team = command.team ?? this.pickJoinTeam();
        if (!team) return;
        this.addBot(team, command.role);
        return;
      }

      case "fillBots": {
        if (!this.canManageBots(sessionId)) return;
        const selection = command.team ?? "all";
        if (!isBotTeamSelection(selection)) return;
        this.fillBots(selection);
        return;
      }

      case "removeBot": {
        if (!this.canManageBots(sessionId)) return;
        if (typeof command.botId !== "string" || !command.botId) return;
        const target = this.state.players.get(command.botId);
        if (!target?.isBot) return;
        this.removePlayer(command.botId);
        return;
      }

      case "clearBots": {
        if (!this.canManageBots(sessionId)) return;
        const selection = command.team ?? "all";
        if (!isBotTeamSelection(selection)) return;
        this.clearBots(selection);
        return;
      }
    }
  }

  private canManageBots(sessionId: string): boolean {
    if (this.state.phase !== "lobby") return false;
    if (this.options.simulation && sessionId === SIMULATION_CONTROLLER) return true;
    const player = this.state.players.get(sessionId);
    return !!player && !player.isBot && !player.pending;
  }

  private teamCount(team: TeamKey): number {
    return team === "blue" ? this.blueTeamCount : this.goldTeamCount;
  }

  private pickJoinTeam(): TeamKey | null {
    const blueOpen = this.blueTeamCount < TEAM_FILL_TARGET;
    const goldOpen = this.goldTeamCount < TEAM_FILL_TARGET;
    if (!blueOpen && !goldOpen) return null;
    if (!blueOpen) return "gold";
    if (!goldOpen) return "blue";
    return this.blueTeamCount <= this.goldTeamCount ? "blue" : "gold";
  }

  private teamSpawn(team: string, role: RoleKey): { x: number; y: number } {
    return getTeamSpawn(team, ROLE_CONFIG[role].hitboxW);
  }

  private evictBotForHuman(): boolean {
    let nonKingId: string | null = null;
    const kingIds: string[] = [];
    this.state.players.forEach((player, id) => {
      if (!player.isBot) return;
      if (player.role !== "king") {
        if (!nonKingId) nonKingId = id;
      } else {
        kingIds.push(id);
      }
    });
    if (nonKingId) {
      this.removePlayer(nonKingId, { awardKingKill: false });
      return true;
    }

    // Only King bots remain as eviction candidates. Replace the King on the
    // same team with an active human so no team loses its King mid-match.
    for (const kingId of kingIds) {
      const king = this.state.players.get(kingId);
      if (!king) continue;
      const replacementId = this.findKingReplacement(king.team);
      if (!replacementId) continue;
      this.removePlayer(kingId, { awardKingKill: false });
      this.promoteToKing(replacementId, king.team);
      return true;
    }
    return false;
  }

  private findKingReplacement(team: string): string | null {
    let aliveCandidate: string | null = null;
    let anyCandidate: string | null = null;
    this.state.players.forEach((player, id) => {
      if (player.isBot || player.pending || player.team !== team) return;
      if (player.role === "king" || !this.sessions.has(id)) return;
      if (!anyCandidate) anyCandidate = id;
      if (player.alive && player.hp > 0 && !aliveCandidate) aliveCandidate = id;
    });
    return aliveCandidate ?? anyCandidate;
  }

  private promoteToKing(sessionId: string, team: string): void {
    const player = this.state.players.get(sessionId);
    if (!player || player.role === "king") return;
    player.role = "king";
    const session = this.sessions.get(sessionId);
    if (!session) return;

    const body = session.body;
    const spawn = this.teamSpawn(team, "king");
    body.spawnX = spawn.x;
    body.spawnY = spawn.y;
    if (body.hp > 0) {
      const oldHeight = body.height;
      applyRole(body, "king");
      if (body.onGround) body.y -= body.height - oldHeight;
    }
    writeBodyToPlayer(body, player);
  }

  private createPlayer(
    sessionId: string,
    team: TeamKey,
    role: RoleKey,
    isBot: boolean,
    pending: boolean,
  ): PlayerSchema {
    if (team === "blue") this.blueTeamCount++;
    else this.goldTeamCount++;

    const spawn = this.teamSpawn(team, role);
    const spawnX = spawn.x;
    const spawnY = spawn.y;

    const player = new PlayerSchema();
    player.id = sessionId;
    player.team = team;
    player.role = role;
    player.isBot = isBot;
    player.x = spawnX;
    player.y = spawnY;
    player.hp = ROLE_CONFIG[role].hp;
    player.maxHp = ROLE_CONFIG[role].hp;
    player.pending = pending;
    // `alive` defaults true, which would make the client's own local
    // prediction (gated on phase "playing" + localPlayer.alive) kick in
    // immediately -- before this player has a body/session to predict
    // against. Keep them marked not-alive until confirmJoin spawns them in.
    if (player.pending) player.alive = false;

    this.state.players.set(sessionId, player);

    if (!player.pending) {
      this.spawnSession(sessionId, spawnX, spawnY, role);
      writeBodyToPlayer(this.sessions.get(sessionId)!.body, player);
      player.alive = true;
      if (isBot) this.bots.addBot(sessionId, team);
    }
    return player;
  }

  private allocateBotId(): string {
    let id = `bot-${this.nextBotNumber}`;
    while (this.state.players.has(id)) {
      this.nextBotNumber++;
      id = `bot-${this.nextBotNumber}`;
    }
    this.nextBotNumber++;
    return id;
  }

  private rosterEntries(): RosterEntry[] {
    const entries: RosterEntry[] = [];
    this.state.players.forEach((player) => {
      entries.push({ team: player.team, role: player.role });
    });
    return entries;
  }

  private addBot(team: TeamKey, requestedRole?: RoleKey): string | null {
    if (this.state.phase !== "lobby") return null;
    if (this.state.players.size >= ROOM_MAX_PLAYERS) return null;
    if (this.teamCount(team) >= TEAM_FILL_TARGET) return null;

    const role = requestedRole ?? pickDeficitRole(team, this.rosterEntries());
    if (!role) return null;
    if (role === "king" && hasTeamKing(this.rosterEntries(), team)) return null;

    const id = this.allocateBotId();
    this.createPlayer(id, team, role, true, false);
    return id;
  }

  private fillBots(selection: BotTeamSelection): void {
    const teams: TeamKey[] = selection === "all" ? ["blue", "gold"] : [selection];
    for (const team of teams) {
      while (
        this.teamCount(team) < TEAM_FILL_TARGET &&
        this.state.players.size < ROOM_MAX_PLAYERS
      ) {
        const role = pickDeficitRole(team, this.rosterEntries());
        if (!role) break;
        const id = this.addBot(team, role);
        if (!id) break;
      }
    }
  }

  private clearBots(selection: BotTeamSelection): void {
    const ids: string[] = [];
    this.state.players.forEach((player, id) => {
      if (!player.isBot) return;
      if (selection !== "all" && player.team !== selection) return;
      ids.push(id);
    });
    for (const id of ids) this.removePlayer(id);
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
    this.gameplayTick = 0;
    this.state.blueScore = 0;
    this.state.goldScore = 0;
    this.state.winner = "";
    this.state.winCondition = "";

    this.state.players.forEach((player) => {
      const body = this.sessions.get(player.id)?.body;
      if (!body) return;

      const role = decodeRole(player.role);
      const spawn = this.teamSpawn(player.team, role);
      body.spawnX = spawn.x;
      body.spawnY = spawn.y;
      applyRole(body, role);
      resetBody(body);
      writeBodyToPlayer(body, player);
      player.alive = true;
      player.carrying = false;
    });
    this.bots.resetAll();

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
    const dtMs = dt * 1000;
    this.gameplayTick++;

    // Phase 1: consume respawn timers before building the shared snapshot.
    const active: Array<{
      sessionId: string;
      session: PlayerSession;
      body: EntityBody;
      player: PlayerSchema | undefined;
    }> = [];
    for (const [sessionId, session] of this.sessions) {
      const body = session.body;
      const player = this.state.players.get(sessionId);

      if (body.respawnTimer > 0) {
        // Consume (discard) inputs while dead so stale frames don't replay on
        // respawn.
        if (!player?.isBot) nextInput(sessionId);
        body.respawnTimer -= dtMs;
        if (player) writeBodyToPlayer(body, player);
        if (body.respawnTimer <= 0) {
          this.respawnPlayer(sessionId);
        }
        continue;
      }
      active.push({ sessionId, session, body, player });
    }

    // Phase 2: every brain/input sees the same pre-movement snapshot.
    const entries: TickEntry[] = [];
    for (const { sessionId, session, body, player } of active) {
      const input = player?.isBot
        ? this.bots.input(sessionId, this.buildBotWorld(sessionId, player, body), dtMs)
        : nextInput(sessionId);
      entries.push({
        sessionId,
        session,
        body,
        player,
        input,
        dashStarted: canStartDash(body, input),
        wasDashingBefore: body.dashTimer > 0,
        isDashing: false,
      });
    }

    // Phase 3: advance all bodies before resolving any cross-body effects.
    for (const entry of entries) {
      const { body, input, session, player } = entry;
      stepBody(body, this.map, input, dt);
      // Include the final dash tick and a dash cancelled by landing on the
      // same tick it started.
      const isDashing = entry.wasDashingBefore || entry.dashStarted;
      if (isDashing && !session.wasDashing) {
        session.dashHits.clear();
        if (player) player.attackSeq++;
      }
      session.wasDashing = isDashing;
      entry.isDashing = isDashing;
    }

    // Phase 4: gather and apply dash hits from the post-movement snapshot.
    this.applyDashHits(entries);

    for (const entry of entries) {
      if (!entry.player) continue;
      writeBodyToPlayer(entry.body, entry.player);
      entry.player.alive = entry.body.hp > 0;
    }

    if (this.state.phase === "playing") this.updateResources();
  }

  private buildBotWorld(
    sessionId: string,
    player: PlayerSchema,
    body: PlayerSession["body"],
  ): BotWorld {
    const team: TeamKey = player.team === "gold" ? "gold" : "blue";
    const players: BotPlayerView[] = [];
    this.state.players.forEach((entry, id) => {
      const entryBody = this.sessions.get(id)?.body;
      if (!entryBody) return;
      players.push({
        id,
        team: entry.team === "gold" ? "gold" : "blue",
        role: decodeRole(entry.role),
        body: entryBody,
        isBot: entry.isBot,
        carrying: entry.carrying,
      });
    });

    const resources: BotResourceView[] = [];
    this.state.resources.forEach((resource, id) => {
      resources.push({
        id,
        x: resource.x,
        y: resource.y,
        active: resource.active,
        carriedBy: resource.carriedBy,
      });
    });

    return {
      selfId: sessionId,
      team,
      role: decodeRole(player.role),
      body,
      selfCarrying: player.carrying,
      players,
      resources,
      blueScore: this.state.blueScore,
      goldScore: this.state.goldScore,
      blueResources: this.state.blueResources,
      goldResources: this.state.goldResources,
      map: this.map,
    };
  }

  private updateResources() {
    const entries = [...this.state.resources.entries()].sort(([a], [b]) => a.localeCompare(b));

    // Deliveries and carrier tracking first, without deciding victory mid-loop.
    for (const [, resource] of entries) {
      if (resource.carriedBy) {
        const carrierBody = this.sessions.get(resource.carriedBy)?.body;
        const carrierPlayer = this.state.players.get(resource.carriedBy);

        if (!carrierBody || !carrierPlayer || carrierPlayer.hp <= 0) {
          // Dropped by a killed/disconnected carrier -- stays exactly where
          // it fell, active and uncarried, so it can be picked up again on a
          // later tick. No respawn, no teleport to spawn.
          if (carrierPlayer) carrierPlayer.carrying = false;
          resource.carriedBy = "";
          continue;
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
        }
      }
    }

    // Pickups: choose by distance, then a stable tie-break that does not
    // depend on session insertion order or bot creation order.
    for (const [resourceId, resource] of entries) {
      if (!resource.active || resource.carriedBy) continue;
      let best: { sessionId: string; player: PlayerSchema; dist2: number } | null = null;
      for (const [sessionId, { body }] of this.sessions) {
        if (!ROLE_CONFIG[body.role].canCarry || body.hp <= 0) continue;
        const player = this.state.players.get(sessionId);
        if (!player || player.carrying) continue;
        if (!isInPickupRange(body, resource)) continue;

        const dx = body.x + body.width / 2 - resource.x;
        const dy = body.y + body.height / 2 - resource.y;
        const dist2 = dx * dx + dy * dy;
        const wins =
          !best ||
          dist2 < best.dist2 - 0.000001 ||
          (Math.abs(dist2 - best.dist2) <= 0.000001 &&
            this.pickupTieBreakWins(resourceId, player, sessionId, best.player, best.sessionId));
        if (wins) {
          best = { sessionId, player, dist2 };
        }
      }
      if (best) {
        resource.carriedBy = best.sessionId;
        best.player.carrying = true;
      }
    }

    this.checkVictory();
  }

  private pickupTieBreakWins(
    resourceId: string,
    candidatePlayer: PlayerSchema,
    candidateId: string,
    incumbentPlayer: PlayerSchema,
    incumbentId: string,
  ): boolean {
    if (candidatePlayer.team !== incumbentPlayer.team) {
      const preferred =
        tieBreakHash(`${resourceId}:${this.gameplayTick}`) % 2 === 0 ? "blue" : "gold";
      if (candidatePlayer.team === preferred) return true;
      if (incumbentPlayer.team === preferred) return false;
      return candidatePlayer.team < incumbentPlayer.team;
    }
    return compareNaturalIds(candidateId, incumbentId) < 0;
  }

  private applyDashHits(entries: TickEntry[]) {
    if (this.state.phase !== "playing") return;

    const targets: CombatTarget[] = [];
    for (const [sessionId, { body }] of this.sessions) {
      const team = this.getPlayerTeam(sessionId);
      if (team) targets.push({ sessionId, body, team });
    }

    interface PendingHit {
      attackerTeam: string;
      damage: number;
    }
    const hitsByTarget = new Map<string, PendingHit[]>();

    for (const entry of entries) {
      if (!entry.isDashing) continue;
      const attacker = entry.body;
      if (attacker.hp <= 0) continue;
      const attackerTeam = this.getPlayerTeam(entry.sessionId);
      if (!attackerTeam) continue;

      const hits = findDashHitTargets(
        entry.sessionId,
        attacker,
        attackerTeam,
        targets,
        entry.session.dashHits,
      );
      for (const hit of hits) {
        entry.session.dashHits.add(hit.sessionId);
        let list = hitsByTarget.get(hit.sessionId);
        if (!list) {
          list = [];
          hitsByTarget.set(hit.sessionId, list);
        }
        list.push({ attackerTeam, damage: attacker.damage });
      }
    }

    for (const targetId of [...hitsByTarget.keys()].sort()) {
      const hits = hitsByTarget.get(targetId)!;
      const target = this.sessions.get(targetId)?.body;
      const targetPlayer = this.state.players.get(targetId);
      if (!target || target.hp <= 0) continue;

      let totalDamage = 0;
      for (const hit of hits) {
        totalDamage += hit.damage;
        if (targetPlayer) targetPlayer.hitSeq++;
      }
      target.hp -= totalDamage;

      if (target.hp <= 0) {
        target.hp = 0;
        target.respawnTimer = RESPAWN_TIME;
        target.vx = 0;
        target.vy = 0;

        if (targetPlayer) {
          targetPlayer.hp = 0;
          targetPlayer.alive = false;
          if (targetPlayer.isBot) this.bots.resetBot(targetId);
        }

        if (targetPlayer?.role === "king") {
          if (hits[0].attackerTeam === "blue") this.state.blueScore++;
          else this.state.goldScore++;
        }
      }
    }

    this.checkVictory();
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
        const spawn = this.teamSpawn(player.team, role);
        player.pending = false;
        player.x = spawn.x;
        player.y = spawn.y;
        this.spawnSession(player.id, spawn.x, spawn.y, role);
      }

      player.ready = false;
      player.carrying = false;
      player.hp = cfg.hp;
      player.maxHp = cfg.hp;

      const session = this.sessions.get(player.id);
      if (session) {
        const body = session.body;
        const spawn = this.teamSpawn(player.team, role);
        body.spawnX = spawn.x;
        body.spawnY = spawn.y;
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
    this.bots.resetAll();
  }

  private respawnPlayer(sessionId: string) {
    const session = this.sessions.get(sessionId);
    const body = session?.body;
    const player = this.state.players.get(sessionId);
    if (!body || !session || !player) return;

    const role = decodeRole(player.role);
    const spawn = this.teamSpawn(player.team, role);
    body.spawnX = spawn.x;
    body.spawnY = spawn.y;
    applyRole(body, role);
    session.dashHits.clear();
    session.wasDashing = false;
    resetBody(body);
    writeBodyToPlayer(body, player);
    player.alive = true;
    if (player.isBot) this.bots.resetBot(sessionId);
  }

  private getPlayerTeam(sessionId: string): string | undefined {
    return this.state.players.get(sessionId)?.team;
  }
}

interface TickEntry {
  sessionId: string;
  session: PlayerSession;
  body: EntityBody;
  player: PlayerSchema | undefined;
  input: PhysicsInput | null;
  dashStarted: boolean;
  wasDashingBefore: boolean;
  isDashing: boolean;
}

function tieBreakHash(value: string): number {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function compareNaturalIds(a: string, b: string): number {
  const left = a.split(/(\d+)/);
  const right = b.split(/(\d+)/);
  const length = Math.min(left.length, right.length);
  for (let i = 0; i < length; i++) {
    const l = left[i];
    const r = right[i];
    if (l === r) continue;
    const ln = Number(l);
    const rn = Number(r);
    if (Number.isFinite(ln) && Number.isFinite(rn) && l !== "" && r !== "") {
      return ln - rn;
    }
    return l < r ? -1 : 1;
  }
  return left.length - right.length;
}

function isTeamKey(value: unknown): value is TeamKey {
  return value === "blue" || value === "gold";
}

function isBotTeamSelection(value: unknown): value is BotTeamSelection {
  return value === "all" || isTeamKey(value);
}
