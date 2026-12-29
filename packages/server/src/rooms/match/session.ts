import type { EntityBody } from "@space-king/shared";

// Everything the room tracks for one connected player, keyed by sessionId in
// the room's `sessions` map. Created once in onJoin, destroyed once in onLeave.
export interface PlayerSession {
  body: EntityBody;
  // Targets already hit by the current dash, so one dash can't multi-hit the
  // same target across ticks. Cleared (not reallocated) each time a new dash
  // starts -- see MatchEngine.updateGameplay.
  dashHits: Set<string>;
  wasDashing: boolean;
}

export function createPlayerSession(body: EntityBody): PlayerSession {
  return { body, dashHits: new Set(), wasDashing: false };
}
