import { describe, expect, it } from "vitest";
import { KING_KILLS_TO_WIN, RESOURCE_WIN_SCORE } from "@space-king/shared";
import { evaluateVictory } from "./victory.js";

describe("evaluateVictory", () => {
  it("returns null before either threshold is reached", () => {
    expect(evaluateVictory(0, 0, 0, 0)).toBeNull();
    expect(evaluateVictory(KING_KILLS_TO_WIN - 1, 0, RESOURCE_WIN_SCORE - 1, 0)).toBeNull();
  });

  it("awards a military victory to blue", () => {
    expect(evaluateVictory(KING_KILLS_TO_WIN, 0, 0, 0)).toEqual({
      winner: "blue",
      condition: "military",
    });
  });

  it("awards a military victory to gold", () => {
    expect(evaluateVictory(0, KING_KILLS_TO_WIN, 0, 0)).toEqual({
      winner: "gold",
      condition: "military",
    });
  });

  it("awards economic victories", () => {
    expect(evaluateVictory(0, 0, RESOURCE_WIN_SCORE, 0)).toEqual({
      winner: "blue",
      condition: "economic",
    });
    expect(evaluateVictory(0, 0, 0, RESOURCE_WIN_SCORE)).toEqual({
      winner: "gold",
      condition: "economic",
    });
  });

  it("prefers the military condition when both are met", () => {
    expect(evaluateVictory(KING_KILLS_TO_WIN, 0, RESOURCE_WIN_SCORE, RESOURCE_WIN_SCORE)).toEqual({
      winner: "blue",
      condition: "military",
    });
  });
});
