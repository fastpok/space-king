import type { InputState } from "./InputManager";

export type TouchAction = "left" | "right" | "jump" | "attack";

const ACTIONS: TouchAction[] = ["left", "right", "jump", "attack"];

/**
 * Pure touch input state shared by the on-screen controls and the game loop.
 *
 * Pointers are tracked by id so several fingers can hold different buttons at
 * once (move + jump + dive). Jump and attack are latched for one sampled tick:
 * the game reads input at a fixed 60 Hz, and a quick tap can otherwise start
 * and end between two samples.
 */
export class TouchInput {
  private pointers = new Map<number, TouchAction>();
  private active: Record<TouchAction, Set<number>> = {
    left: new Set(),
    right: new Set(),
    jump: new Set(),
    attack: new Set(),
  };
  private jumpLatch = false;
  private attackLatch = false;

  press(action: TouchAction, pointerId: number): void {
    if (this.pointers.get(pointerId) === action) return;
    this.releasePointer(pointerId);
    const wasActive = this.active[action].size > 0;
    this.active[action].add(pointerId);
    this.pointers.set(pointerId, action);
    if (!wasActive) {
      if (action === "jump") this.jumpLatch = true;
      if (action === "attack") this.attackLatch = true;
    }
  }

  releasePointer(pointerId: number, expectedAction?: TouchAction): void {
    const action = this.pointers.get(pointerId);
    if (!action) return;
    if (expectedAction && action !== expectedAction) return;
    this.pointers.delete(pointerId);
    this.active[action].delete(pointerId);
  }

  clear(): void {
    this.pointers.clear();
    for (const action of ACTIONS) this.active[action].clear();
    this.jumpLatch = false;
    this.attackLatch = false;
  }

  isPressed(action: TouchAction): boolean {
    return this.active[action].size > 0;
  }

  /** Consume one fixed-tick input sample; latched taps are cleared. */
  getState(): InputState {
    const state: InputState = {
      left: this.isPressed("left"),
      right: this.isPressed("right"),
      jump: this.isPressed("jump") || this.jumpLatch,
      attack: this.isPressed("attack") || this.attackLatch,
    };
    this.jumpLatch = false;
    this.attackLatch = false;
    return state;
  }
}
