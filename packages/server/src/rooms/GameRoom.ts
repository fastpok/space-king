import { type Client, Room } from "@colyseus/core";
import {
  type GameRoomState,
  isRoleKey,
  MoveInput,
  SNAPSHOT_RATE,
  TICK_RATE,
} from "@space-king/shared";
import { MatchEngine } from "./match/MatchEngine.js";

// Thin Colyseus adapter over MatchEngine: owns the input buffer and mirrored
// schema state, translates wire messages into engine commands, and exposes
// room metadata. All rules and lifecycle live in the engine.
export class GameRoom extends Room<{ state: GameRoomState; input: MoveInput }> {
  // Colyseus 0.18 buffers decoded inputs per client. An empty tick synthesizes
  // all-false input: the client predicts exactly the inputs it sends, so the
  // server must not keep applying a stale "move right" frame on a gap.
  inputs = this.defineInput(MoveInput, {
    bufferMaxSize: 64,
    idle: true,
  });

  private engine!: MatchEngine;
  private lastMetaPhase = "";
  private lastMetaCount = -1;

  onCreate() {
    this.engine = new MatchEngine();
    this.state = this.engine.state;
    this.maxClients = 8;
    this.syncMetadata();
    this.setFixedTimestep((ctx) => this.gameLoop(ctx.dtMs), 1 / TICK_RATE);
    this.setPatchRate(SNAPSHOT_RATE);

    this.onMessage("ready", (client, message) => {
      const ready = payloadField(message, "ready");
      if (typeof ready !== "boolean") return;
      this.engine.command(client.sessionId, { type: "ready", ready });
      this.syncMetadata();
    });

    this.onMessage("selectRole", (client, message) => {
      const role = payloadField(message, "role");
      if (typeof role !== "string" || !isRoleKey(role)) return;
      this.engine.command(client.sessionId, { type: "selectRole", role });
      this.syncMetadata();
    });

    this.onMessage("selectTeam", (client, message) => {
      const team = payloadField(message, "team");
      if (team !== "blue" && team !== "gold") return;
      this.engine.command(client.sessionId, { type: "selectTeam", team });
      this.syncMetadata();
    });

    // Late joiner locking in the team/role they picked in the lobby-style
    // screen the client still shows them post-lobby.
    this.onMessage("confirmJoin", (client) => {
      this.engine.command(client.sessionId, { type: "confirmJoin" });
      this.syncMetadata();
    });

    this.onMessage("startGame", (client) => {
      this.engine.command(client.sessionId, { type: "startGame" });
      this.syncMetadata();
    });
  }

  onJoin(client: Client) {
    this.engine.addPlayer(client.sessionId);
    this.syncMetadata();
  }

  onLeave(client: Client) {
    this.engine.removePlayer(client.sessionId);
    this.syncMetadata();
  }

  private syncMetadata() {
    const phase = this.engine.state.phase;
    const playerCount = this.engine.state.players.size;
    if (phase === this.lastMetaPhase && playerCount === this.lastMetaCount) return;
    this.lastMetaPhase = phase;
    this.lastMetaCount = playerCount;
    void this.setMetadata({ phase, playerCount }).catch((error) => {
      console.error("Failed to update room metadata", error);
    });
  }

  private gameLoop(dtMs: number) {
    this.engine.step(dtMs, (sessionId) => this.inputs.get(sessionId)?.next() ?? null);
    this.syncMetadata();
  }
}

function payloadField(message: unknown, field: string): unknown {
  if (typeof message !== "object" || message === null) return undefined;
  return (message as Record<string, unknown>)[field];
}
