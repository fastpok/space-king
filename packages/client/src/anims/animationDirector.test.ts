import { describe, expect, it } from "vitest";
import { type AnimationInput, decideAnimation } from "./animationDirector";

const BASE: AnimationInput = {
  alive: true,
  wasAlive: true,
  isLocal: false,
  wasAttacking: false,
  hitChanged: false,
  attackChanged: false,
  local: null,
  dx: 0,
  vy: 0,
  previousFacingRight: true,
};

describe("decideAnimation - death", () => {
  it("plays death and leaves facing untouched", () => {
    const decision = decideAnimation({ ...BASE, alive: false });
    expect(decision.action).toEqual({ kind: "death" });
    expect(decision.facingRight).toBeNull();
    expect(decision.wasAttacking).toBe(false);
  });

  it("only clears the hit-flash on the alive->dead transition tick", () => {
    const dying = decideAnimation({ ...BASE, alive: false, wasAlive: true });
    expect(dying.clearHitFlashOnDeath).toBe(true);

    const alreadyDead = decideAnimation({ ...BASE, alive: false, wasAlive: false });
    expect(alreadyDead.clearHitFlashOnDeath).toBe(false);
  });
});

describe("decideAnimation - attack priority", () => {
  it("remote attackSeq change forces the attack anim even mid-movement", () => {
    const decision = decideAnimation({ ...BASE, isLocal: false, attackChanged: true, dx: 5 });
    expect(decision.action).toEqual({ kind: "attack", force: true });
    expect(decision.wasAttacking).toBe(true);
  });

  it("an in-progress attack overrides movement for both local and remote", () => {
    const remote = decideAnimation({ ...BASE, wasAttacking: true, dx: 5 });
    expect(remote.action).toEqual({ kind: "attack", force: false });

    const local = decideAnimation({
      ...BASE,
      isLocal: true,
      wasAttacking: true,
      local: { onGround: true, vx: 100, facingRight: true },
    });
    expect(local.action).toEqual({ kind: "attack", force: false });
  });

  it("local attacks don't get a forced re-trigger (that's the remote-only signal)", () => {
    const decision = decideAnimation({
      ...BASE,
      isLocal: true,
      attackChanged: true,
      local: { onGround: true, vx: 0, facingRight: true },
    });
    expect(decision.action).not.toEqual({ kind: "attack", force: true });
  });
});

describe("decideAnimation - local movement", () => {
  const local = (onGround: boolean, vx: number) =>
    decideAnimation({ ...BASE, isLocal: true, local: { onGround, vx, facingRight: true } });

  it("walks when grounded and moving", () => {
    expect(local(true, 150).action).toEqual({ kind: "movement", key: "walk" });
  });

  it("idles when grounded and still", () => {
    expect(local(true, 0).action).toEqual({ kind: "movement", key: "idle" });
  });

  it("plays air when not grounded, regardless of vx", () => {
    expect(local(false, 0).action).toEqual({ kind: "movement", key: "air" });
  });

  it("uses the predicted body's own facing, not the position delta", () => {
    const decision = decideAnimation({
      ...BASE,
      isLocal: true,
      dx: -10,
      local: { onGround: true, vx: 0, facingRight: true },
    });
    expect(decision.facingRight).toBe(true);
  });
});

describe("decideAnimation - remote movement (also used for local-without-a-body-yet)", () => {
  it("walks when moving horizontally and roughly level", () => {
    const decision = decideAnimation({ ...BASE, dx: 5, vy: 0 });
    expect(decision.action).toEqual({ kind: "movement", key: "walk" });
  });

  it("plays air whenever vertical speed is significant, even mid-horizontal-move", () => {
    const decision = decideAnimation({ ...BASE, dx: 5, vy: 50 });
    expect(decision.action).toEqual({ kind: "movement", key: "air" });
  });

  it("idles when roughly stationary", () => {
    const decision = decideAnimation({ ...BASE, dx: 0.1, vy: 0 });
    expect(decision.action).toEqual({ kind: "movement", key: "idle" });
  });

  it("derives facing from the position delta, falling back to the previous facing when stationary", () => {
    expect(decideAnimation({ ...BASE, dx: -5 }).facingRight).toBe(false);
    expect(decideAnimation({ ...BASE, dx: 5 }).facingRight).toBe(true);
    expect(decideAnimation({ ...BASE, dx: 0, previousFacingRight: false }).facingRight).toBe(false);
  });

  it("a local player without a predicted body yet falls back to remote-style inference", () => {
    const decision = decideAnimation({ ...BASE, isLocal: true, local: null, dx: 5, vy: 0 });
    expect(decision.action).toEqual({ kind: "movement", key: "walk" });
  });
});

describe("decideAnimation - hit flash", () => {
  it("only triggers when alive and hitChanged", () => {
    expect(decideAnimation({ ...BASE, hitChanged: true }).triggerHitFlash).toBe(true);
    expect(decideAnimation({ ...BASE, hitChanged: false }).triggerHitFlash).toBe(false);
    expect(decideAnimation({ ...BASE, alive: false, hitChanged: true }).triggerHitFlash).toBe(
      false,
    );
  });
});
