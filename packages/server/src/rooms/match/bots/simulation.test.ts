import { describe, expect, it } from "vitest";
import { compareOrderedResults, type MatchSimulationResult, runBotMatch } from "./simulation.js";

const LOCKSTEP_FAIL_TICKS = 60;
const MAX_MATCH_SECONDS = 300;

function expectCleanMatch(result: MatchSimulationResult) {
  expect(result.timeout, `${result.name} timed out`).toBe(false);
  expect(result.phase).toBe("gameover");
  expect(result.winner).not.toBe("");
  expect(result.winCondition).not.toBe("");
  expect(result.stuckBots, `${result.name} stuck bots`).toEqual([]);
  expect(result.maxLockstepTicks, `${result.name} lockstep ticks`).toBeLessThan(
    LOCKSTEP_FAIL_TICKS,
  );
}

describe("bot simulation harness", () => {
  it("finishes pure 4v4 bot matches deterministically regardless of fill order", () => {
    const blueFirst = runBotMatch({
      name: "pure 4v4 blue first",
      group: "pure-4v4 fill order",
      fill: ["blue", "gold"],
      maxSeconds: MAX_MATCH_SECONDS,
    });
    const goldFirst = runBotMatch({
      name: "pure 4v4 gold first",
      group: "pure-4v4 fill order",
      fill: ["gold", "blue"],
      maxSeconds: MAX_MATCH_SECONDS,
    });

    expectCleanMatch(blueFirst);
    expectCleanMatch(goldFirst);

    const [comparison] = compareOrderedResults([blueFirst, goldFirst]);
    expect(comparison?.matches, comparison?.differences.join("; ")).toBe(true);
    expect(blueFirst.blueResources + blueFirst.goldResources).toBeGreaterThanOrEqual(3);
  });

  it("completes a long mixed-role match with an idle human without stalls or lockstep", () => {
    const result = runBotMatch({
      name: "host gold soldier",
      host: { team: "gold", role: "soldier" },
      fill: ["all"],
      maxSeconds: MAX_MATCH_SECONDS,
    });

    expectCleanMatch(result);
    expect(result.players.some((player) => !player.isBot)).toBe(true);
    expect(result.deaths).toBeGreaterThan(0);
    expect(result.respawns).toBeGreaterThan(0);
  });
});
