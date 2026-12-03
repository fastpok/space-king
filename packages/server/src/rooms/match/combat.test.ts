import { describe, expect, it } from "vitest";
import { createBody, type EntityBody } from "@space-king/shared";
import { findDashHitTargets, type CombatTarget } from "./combat.js";

function bodyAt(id: string, x: number, y: number): EntityBody {
  return createBody(id, x, y, "soldier");
}

function target(id: string, team: string, body: EntityBody): CombatTarget {
  return { sessionId: id, team, body };
}

describe("findDashHitTargets", () => {
  const attacker = bodyAt("attacker", 100, 100);

  it("hits an enemy inside the blade zone below the feet", () => {
    const enemy = bodyAt("enemy", 100, attacker.y + attacker.height - 8);
    const hits = findDashHitTargets(
      "attacker",
      attacker,
      "blue",
      [target("enemy", "gold", enemy)],
      new Set(),
    );

    expect(hits.map((hit) => hit.sessionId)).toEqual(["enemy"]);
  });

  it("ignores teammates, dead targets, and already-hit targets", () => {
    const teammate = bodyAt("mate", 100, attacker.y + attacker.height - 8);
    const dead = bodyAt("dead", 100, attacker.y + attacker.height - 8);
    dead.hp = 0;
    const already = bodyAt("already", 100, attacker.y + attacker.height - 8);

    const hits = findDashHitTargets(
      "attacker",
      attacker,
      "blue",
      [
        target("mate", "blue", teammate),
        target("dead", "gold", dead),
        target("already", "gold", already),
      ],
      new Set(["already"]),
    );

    expect(hits).toEqual([]);
  });

  it("ignores targets beyond the blade reach", () => {
    const far = bodyAt("far", 100, attacker.y + attacker.height + 28);
    const hits = findDashHitTargets(
      "attacker",
      attacker,
      "blue",
      [target("far", "gold", far)],
      new Set(),
    );

    expect(hits).toEqual([]);
  });

  it("does nothing when the attacker is dead", () => {
    const deadAttacker = bodyAt("attacker", 100, 100);
    deadAttacker.hp = 0;
    const enemy = bodyAt("enemy", 100, deadAttacker.y + deadAttacker.height - 8);

    const hits = findDashHitTargets(
      "attacker",
      deadAttacker,
      "blue",
      [target("enemy", "gold", enemy)],
      new Set(),
    );

    expect(hits).toEqual([]);
  });
});
