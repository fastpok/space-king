// Decides which animation a player's sprite should be playing and which way
// it should face, given the current server snapshot and (for the local
// player) the predicted body. Pure and Phaser-free by design: GameScene reads
// the decision back and does the actual sprite.play()/setFlipX() calls, plus
// the one piece that genuinely can't be precomputed -- whether the attack
// animation is still playing after this tick's play() call, which can only
// be read back from Phaser itself.

export type AnimationAction =
  | { kind: "death" }
  // force=true: a remote player's attackSeq just changed -- always (re)play,
  // that's the only signal remote players get. force=false: still inside a
  // previously-triggered attack ("wasAttacking" latch) -- only (re)play if
  // something else already knocked the sprite off the attack animation.
  | { kind: "attack"; force: boolean }
  | { kind: "movement"; key: "idle" | "walk" | "air" };

export interface AnimationDecision {
  action: AnimationAction;
  // null = leave facing untouched (matches the original behavior of not
  // flipping a dead sprite).
  facingRight: boolean | null;
  // Provisional "attack in progress" latch for this tick's priority decision
  // (attack overrides movement). The caller still ANDs this with Phaser's
  // real isPlaying state after applying the action -- see GameScene.
  wasAttacking: boolean;
  triggerHitFlash: boolean;
  // True only on the tick a player transitions alive -> dead: caller should
  // cancel any in-flight hit-flash tween/tint immediately.
  clearHitFlashOnDeath: boolean;
}

export interface AnimationInput {
  alive: boolean;
  wasAlive: boolean;
  isLocal: boolean;
  /** Was the attack animation latched as "in progress" as of the last tick. */
  wasAttacking: boolean;
  /** hitSeq changed since the last snapshot. */
  hitChanged: boolean;
  /** attackSeq changed since the last snapshot (the only attack signal remote players get). */
  attackChanged: boolean;
  /** Only present when this is the local player AND its predicted body exists yet. */
  local: { onGround: boolean; vx: number; facingRight: boolean } | null;
  /** Position delta and vertical speed since the last snapshot -- used whenever `local` is null. */
  dx: number;
  vy: number;
  previousFacingRight: boolean;
}

export function decideAnimation(input: AnimationInput): AnimationDecision {
  if (!input.alive) {
    return {
      action: { kind: "death" },
      facingRight: null,
      wasAttacking: false,
      triggerHitFlash: false,
      clearHitFlashOnDeath: input.wasAlive,
    };
  }

  let wasAttacking = input.wasAttacking;
  let action: AnimationAction;

  if (!input.isLocal && input.attackChanged) {
    // Local attacks are triggered instantly on input for responsiveness
    // (see runLocalPrediction); remote players have no other signal.
    wasAttacking = true;
    action = { kind: "attack", force: true };
  } else if (wasAttacking) {
    // Attack takes priority over walk/air -- otherwise resuming movement or
    // leaving the ground mid-swing would instantly cut the animation short.
    action = { kind: "attack", force: false };
  } else if (input.isLocal && input.local) {
    if (input.local.onGround) {
      action = { kind: "movement", key: Math.abs(input.local.vx) > 0 ? "walk" : "idle" };
    } else {
      action = { kind: "movement", key: "air" };
    }
  } else {
    // True remote player, or the local player whose prediction body hasn't
    // been created yet this frame -- infer movement from the position delta.
    if (Math.abs(input.dx) > 0.5 && Math.abs(input.vy) < 1) {
      action = { kind: "movement", key: "walk" };
    } else if (Math.abs(input.vy) >= 1) {
      action = { kind: "movement", key: "air" };
    } else {
      action = { kind: "movement", key: "idle" };
    }
  }

  const facingRight =
    input.isLocal && input.local
      ? input.local.facingRight
      : input.dx < -0.5
        ? false
        : input.dx > 0.5
          ? true
          : input.previousFacingRight;

  return {
    action,
    facingRight,
    wasAttacking,
    triggerHitFlash: input.hitChanged,
    clearHitFlashOnDeath: false,
  };
}
