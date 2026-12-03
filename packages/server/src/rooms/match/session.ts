import type { EntityBody } from "@space-king/shared";

export interface StoredInput {
  seq: number;
  left: boolean;
  right: boolean;
  jump: boolean;
  attack: boolean;
}

// Everything the room tracks for one connected player, keyed by sessionId in
// the room's `sessions` map. Created once in onJoin, destroyed once in onLeave.
export interface PlayerSession {
  body: EntityBody;
  inputQueue: StoredInput[];
  lastInput: StoredInput | null;
  // Targets already hit by the current dash, so one dash can't multi-hit the
  // same target across ticks. Cleared (not reallocated) each time a new dash
  // starts -- see GameRoom.updateGameplay.
  dashHits: Set<string>;
  wasDashing: boolean;
}

export function createPlayerSession(body: EntityBody): PlayerSession {
  return { body, inputQueue: [], lastInput: null, dashHits: new Set(), wasDashing: false };
}

export function isValidInput(msg: unknown): msg is StoredInput {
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

// Advances one tick of the per-session input queue. Falling back to lastInput
// keeps a body moving through a dropped packet instead of freezing for a tick;
// `seq` is null when the tick reused the previous input (nothing new to ack).
export function advanceInput(session: PlayerSession): {
  input: StoredInput | null;
  seq: number | null;
} {
  const queued = session.inputQueue.length > 0 ? session.inputQueue.shift()! : null;
  if (queued) session.lastInput = queued;
  return { input: queued ?? session.lastInput, seq: queued?.seq ?? null };
}
