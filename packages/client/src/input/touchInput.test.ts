import { describe, expect, it } from "vitest";
import { TouchInput } from "./touchInput";

describe("TouchInput", () => {
  it("holds directional buttons per pointer and releases them independently", () => {
    const input = new TouchInput();
    input.press("right", 1);
    input.press("jump", 2);

    expect(input.getState()).toEqual({ left: false, right: true, jump: true, attack: false });

    input.releasePointer(1);
    expect(input.getState()).toEqual({ left: false, right: false, jump: true, attack: false });

    input.releasePointer(2);
    expect(input.getState()).toEqual({ left: false, right: false, jump: false, attack: false });
  });

  it("latches a quick attack tap for the next sampled tick", () => {
    const input = new TouchInput();
    input.press("attack", 1);
    input.releasePointer(1);

    expect(input.getState().attack).toBe(true);
    expect(input.getState().attack).toBe(false);
  });

  it("latches jump for one tick but keeps it held while the finger is down", () => {
    const input = new TouchInput();
    input.press("jump", 1);
    input.releasePointer(1);

    expect(input.getState().jump).toBe(true);
    expect(input.getState().jump).toBe(false);

    input.press("jump", 2);
    expect(input.getState().jump).toBe(true);
    expect(input.getState().jump).toBe(true);
  });

  it("does not set a new latch when a second finger joins an already-held action", () => {
    const input = new TouchInput();
    input.press("jump", 1);
    expect(input.getState().jump).toBe(true);

    input.press("jump", 2);
    expect(input.getState().jump).toBe(true);
    input.releasePointer(1);
    input.releasePointer(2);
    expect(input.getState().jump).toBe(false);
  });

  it("keeps the action held if one of two pointers lifts", () => {
    const input = new TouchInput();
    input.press("right", 1);
    input.press("right", 2);
    input.releasePointer(1);
    expect(input.isPressed("right")).toBe(true);
    input.releasePointer(2);
    expect(input.isPressed("right")).toBe(false);
  });

  it("ignores a release aimed at a different action", () => {
    const input = new TouchInput();
    input.press("right", 1);

    input.releasePointer(1, "jump");

    expect(input.isPressed("right")).toBe(true);
    input.releasePointer(1, "right");
    expect(input.isPressed("right")).toBe(false);
  });

  it("moves a pointer to its new button and clears everything on cancel", () => {
    const input = new TouchInput();
    input.press("left", 1);
    input.press("right", 1);
    expect(input.getState()).toEqual({ left: false, right: true, jump: false, attack: false });

    input.press("attack", 2);
    input.clear();
    expect(input.getState()).toEqual({ left: false, right: false, jump: false, attack: false });
  });
});
