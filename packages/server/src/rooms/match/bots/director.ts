import type { PhysicsInput, TeamKey } from "@space-king/shared";
import { BotBrain } from "./brain.js";
import { BotTeamMemory } from "./teamMemory.js";
import type { BotWorld } from "./types.js";

// Owns the per-bot brains and the two team blackboards for one MatchEngine.
export class BotDirector {
  private readonly brains = new Map<string, BotBrain>();
  private readonly memory: Record<TeamKey, BotTeamMemory> = {
    blue: new BotTeamMemory(),
    gold: new BotTeamMemory(),
  };

  addBot(id: string, team: TeamKey): void {
    this.removeBot(id);
    this.brains.set(id, new BotBrain(id, this.memory[team]));
  }

  removeBot(id: string): void {
    const brain = this.brains.get(id);
    if (!brain) return;
    brain.reset();
    this.brains.delete(id);
    this.memory.blue.releaseBot(id);
    this.memory.gold.releaseBot(id);
  }

  resetBot(id: string): void {
    this.brains.get(id)?.reset();
  }

  resetAll(): void {
    for (const brain of this.brains.values()) brain.reset();
    this.memory.blue.clear();
    this.memory.gold.clear();
  }

  input(id: string, world: BotWorld, dtMs: number): PhysicsInput {
    let brain = this.brains.get(id);
    if (!brain) {
      brain = new BotBrain(id, this.memory[world.team]);
      this.brains.set(id, brain);
    }
    return brain.think(world, dtMs);
  }
}
