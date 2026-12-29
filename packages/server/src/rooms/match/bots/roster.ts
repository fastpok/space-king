import { decodeRole, type RoleKey, TEAM_FILL_TARGET, type TeamKey } from "@space-king/shared";

// Full bot-filled team composition: one King, one Worker, two Soldiers.
// Humans can still pick freely within the server limits; this only guides the
// automatic role selection used by addBot/fillBots.
export const BOT_TEAM_COMPOSITION = {
  king: 1,
  worker: 1,
  soldier: 2,
} as const satisfies Record<RoleKey, number>;

export interface RosterEntry {
  team: string;
  role: string;
}

export function hasTeamKing(players: Iterable<RosterEntry>, team: TeamKey): boolean {
  for (const player of players) {
    if (player.team === team && decodeRole(player.role) === "king") return true;
  }
  return false;
}

// Pick the next auto-fill role for a team, in deficit priority order:
// King -> Worker -> Soldier. Returns null when the team is already at its
// fill target.
export function pickDeficitRole(team: TeamKey, players: Iterable<RosterEntry>): RoleKey | null {
  let total = 0;
  let kings = 0;
  let workers = 0;
  let soldiers = 0;

  for (const player of players) {
    if (player.team !== team) continue;
    total++;
    const role = decodeRole(player.role);
    if (role === "king") kings++;
    else if (role === "worker") workers++;
    else soldiers++;
  }

  if (total >= TEAM_FILL_TARGET) return null;
  if (kings < BOT_TEAM_COMPOSITION.king) return "king";
  if (workers < BOT_TEAM_COMPOSITION.worker) return "worker";
  if (soldiers < BOT_TEAM_COMPOSITION.soldier) return "soldier";
  return "soldier";
}
