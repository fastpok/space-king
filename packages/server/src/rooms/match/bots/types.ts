import type { EntityBody, MapData, RoleKey, TeamKey } from "@space-king/shared";

// A read-only view of one player for bot perception. The body is a live
// simulation body -- bots may read it, never mutate it; all control goes
// through the PhysicsInput they return to MatchEngine.
export interface BotPlayerView {
  id: string;
  team: TeamKey;
  role: RoleKey;
  body: EntityBody;
  isBot: boolean;
  carrying: boolean;
}

export interface BotResourceView {
  id: string;
  x: number;
  y: number;
  active: boolean;
  carriedBy: string;
}

export interface BotWorld {
  selfId: string;
  team: TeamKey;
  role: RoleKey;
  body: EntityBody;
  selfCarrying: boolean;
  players: readonly BotPlayerView[];
  resources: readonly BotResourceView[];
  blueScore: number;
  goldScore: number;
  blueResources: number;
  goldResources: number;
  map: MapData;
}
