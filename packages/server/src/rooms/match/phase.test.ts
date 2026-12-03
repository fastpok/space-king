import { describe, expect, it } from "vitest";
import { GAMEOVER_DURATION_MS, tickTimer } from "./phase.js";

describe("tickTimer", () => {
  it("subtracts the frame delta", () => {
    expect(tickTimer(1000, 250)).toEqual({ remainingMs: 750, finished: false });
  });

  it("finishes when the timer reaches zero", () => {
    expect(tickTimer(100, 100)).toEqual({ remainingMs: 0, finished: true });
  });

  it("does not clamp past zero, so a long frame cannot skip transitions", () => {
    expect(tickTimer(50, 100)).toEqual({ remainingMs: -50, finished: true });
  });

  it("exposes a positive gameover duration", () => {
    expect(GAMEOVER_DURATION_MS).toBeGreaterThan(0);
  });
});
