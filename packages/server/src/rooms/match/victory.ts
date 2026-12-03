import { KING_KILLS_TO_WIN, RESOURCE_WIN_SCORE } from "@space-king/shared";

export type TeamKey = "blue" | "gold";
export type WinCondition = "military" | "economic";

export interface Victory {
  winner: TeamKey;
  condition: WinCondition;
}

// Military victory takes priority over economic when both thresholds are met
// on the same tick, matching the order the HUD has always reported.
export function evaluateVictory(
  blueScore: number,
  goldScore: number,
  blueResources: number,
  goldResources: number,
): Victory | null {
  if (blueScore >= KING_KILLS_TO_WIN) return { winner: "blue", condition: "military" };
  if (goldScore >= KING_KILLS_TO_WIN) return { winner: "gold", condition: "military" };
  if (blueResources >= RESOURCE_WIN_SCORE) return { winner: "blue", condition: "economic" };
  if (goldResources >= RESOURCE_WIN_SCORE) return { winner: "gold", condition: "economic" };
  return null;
}
