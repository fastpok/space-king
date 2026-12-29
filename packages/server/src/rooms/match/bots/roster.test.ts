import { describe, expect, it } from "vitest";
import { BOT_TEAM_COMPOSITION, hasTeamKing, pickDeficitRole, type RosterEntry } from "./roster.js";

describe("bot roster selection", () => {
  it("fills a team in King -> Worker -> Soldier deficit order", () => {
    const team: RosterEntry[] = [];
    expect(pickDeficitRole("blue", team)).toBe("king");
    team.push({ team: "blue", role: "king" });
    expect(pickDeficitRole("blue", team)).toBe("worker");
    team.push({ team: "blue", role: "worker" });
    expect(pickDeficitRole("blue", team)).toBe("soldier");
    team.push({ team: "blue", role: "soldier" });
    expect(pickDeficitRole("blue", team)).toBe("soldier");
    team.push({ team: "blue", role: "soldier" });
    expect(pickDeficitRole("blue", team)).toBeNull();
  });

  it("counts humans and bots together and ignores the other team", () => {
    const roster: RosterEntry[] = [
      { team: "blue", role: "soldier" },
      { team: "gold", role: "king" },
      { team: "gold", role: "worker" },
    ];
    expect(pickDeficitRole("blue", roster)).toBe("king");
    expect(pickDeficitRole("gold", roster)).toBe("soldier");
    expect(hasTeamKing(roster, "blue")).toBe(false);
    expect(hasTeamKing(roster, "gold")).toBe(true);
  });

  it("matches the documented team composition total", () => {
    const total = Object.values(BOT_TEAM_COMPOSITION).reduce((sum, count) => sum + count, 0);
    expect(total).toBe(4);
  });
});
