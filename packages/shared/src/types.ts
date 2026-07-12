export enum Team {
  Blue = "blue",
  Gold = "gold",
}

export enum Role {
  King = "king",
  Soldier = "soldier",
}

export type GamePhase = "lobby" | "countdown" | "playing" | "gameover";

export interface InputPayload {
  left: boolean;
  right: boolean;
  jump: boolean;
  attack: boolean;
}

export interface EntityState {
  id: string;
  team: Team;
  role: Role;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  carrying: boolean;
  alive: boolean;
}

export interface GameState {
  entities: Record<string, EntityState>;
  blueScore: number;
  goldScore: number;
  maxScore: number;
  winner: Team | null;
  winCondition: "military" | "economic" | null;
}
