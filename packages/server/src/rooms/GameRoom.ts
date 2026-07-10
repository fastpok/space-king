import { Room, Client } from "@colyseus/core";
import { GameRoomState, PlayerSchema } from "@slayer-king/shared";
import { createTestMap, type MapData } from "../map/MapData";
import { createBody, applyInput, stepPhysics, type EntityBody } from "../physics/Physics";

interface StoredInput {
  left: boolean;
  right: boolean;
  jump: boolean;
}

function isValidInput(msg: unknown): msg is StoredInput {
  return (
    typeof msg === "object" &&
    msg !== null &&
    typeof (msg as Record<string, unknown>).left === "boolean" &&
    typeof (msg as Record<string, unknown>).right === "boolean" &&
    typeof (msg as Record<string, unknown>).jump === "boolean"
  );
}

export class GameRoom extends Room<{ state: GameRoomState }> {
  private bodies = new Map<string, EntityBody>();
  private inputs = new Map<string, StoredInput>();
  private blueTeamCount = 0;
  private goldTeamCount = 0;
  private map!: MapData;

  onCreate() {
    this.state = new GameRoomState();
    this.map = createTestMap();
    this.setSimulationInterval((dt) => this.gameLoop(dt), 1000 / 60);

    this.onMessage("input", (client, message) => {
      if (!isValidInput(message)) return;
      this.inputs.set(client.sessionId, message);
    });
  }

  onJoin(client: Client) {
    const team = this.blueTeamCount <= this.goldTeamCount ? "blue" : "gold";
    if (team === "blue") this.blueTeamCount++;
    else this.goldTeamCount++;

    const spawnX = team === "blue" ? 100 : 1100;
    const spawnY = 400;

    const player = new PlayerSchema();
    player.id = client.sessionId;
    player.team = team;
    player.x = spawnX;
    player.y = spawnY;

    this.state.players.set(client.sessionId, player);

    const body = createBody(client.sessionId, spawnX, spawnY);
    this.bodies.set(client.sessionId, body);

    this.inputs.set(client.sessionId, { left: false, right: false, jump: false });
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
  }

  private gameLoop(dtMs: number) {
    const dt = dtMs / 1000;
    for (const [sessionId, input] of this.inputs) {
      const body = this.bodies.get(sessionId);
      if (!body) continue;

      applyInput(body, input);
      stepPhysics(body, this.map, dt);

      const player = this.state.players.get(sessionId);
      if (player) {
        player.x = body.x;
        player.y = body.y;
      }
    }
  }
}
