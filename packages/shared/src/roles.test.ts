import { describe, it, expect } from "vitest";
import { isRoleKey, decodeRole, ROLE_CONFIG } from "./roles.js";

describe("isRoleKey", () => {
  it("accepts every declared role", () => {
    expect(isRoleKey("soldier")).toBe(true);
    expect(isRoleKey("king")).toBe(true);
    expect(isRoleKey("worker")).toBe(true);
  });

  it("rejects anything else", () => {
    expect(isRoleKey("")).toBe(false);
    expect(isRoleKey("Soldier")).toBe(false);
    expect(isRoleKey("archer")).toBe(false);
  });
});

describe("decodeRole", () => {
  it("passes valid role strings through unchanged", () => {
    expect(decodeRole("king")).toBe("king");
    expect(decodeRole("worker")).toBe("worker");
  });

  it("falls back to soldier for a stale/malformed value", () => {
    expect(decodeRole("")).toBe("soldier");
    expect(decodeRole("dragon")).toBe("soldier");
  });
});

describe("ROLE_CONFIG capability flags", () => {
  it("only King and Soldier can fly and attack", () => {
    expect(ROLE_CONFIG.king.canFly).toBe(true);
    expect(ROLE_CONFIG.soldier.canFly).toBe(true);
    expect(ROLE_CONFIG.worker.canFly).toBe(false);

    expect(ROLE_CONFIG.king.canAttack).toBe(true);
    expect(ROLE_CONFIG.soldier.canAttack).toBe(true);
    expect(ROLE_CONFIG.worker.canAttack).toBe(false);
  });

  it("Worker and King can carry resources, Soldier can't", () => {
    expect(ROLE_CONFIG.worker.canCarry).toBe(true);
    expect(ROLE_CONFIG.king.canCarry).toBe(true);
    expect(ROLE_CONFIG.soldier.canCarry).toBe(false);
  });

  it("only Worker takes a plain jump -- King/Soldier fly instead", () => {
    expect(ROLE_CONFIG.worker.canJump).toBe(true);
    expect(ROLE_CONFIG.king.canJump).toBe(false);
    expect(ROLE_CONFIG.soldier.canJump).toBe(false);
  });

  it("everyone is a one-hit kill", () => {
    for (const role of Object.values(ROLE_CONFIG)) {
      expect(role.hp).toBe(1);
    }
  });
});
