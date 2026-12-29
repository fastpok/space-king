import Phaser from "phaser";
import type { InputState } from "./InputManager";
import { TouchInput, type TouchAction } from "./touchInput";
import { drawPlate } from "../ui/buttonPlate";
import { Label, COLORS } from "../ui";

interface ButtonSpec {
  action: TouchAction;
  text: string;
  x: number;
  y: number;
  size: number;
}

// Laid out in the 1280x720 game space, in the bottom corners so both thumbs
// can rest on the controls while the arena stays visible in the middle.
const BUTTONS: ButtonSpec[] = [
  { action: "left", text: "LEFT", x: 112, y: 612, size: 124 },
  { action: "right", text: "RIGHT", x: 264, y: 612, size: 124 },
  { action: "jump", text: "JUMP", x: 1160, y: 600, size: 136 },
  { action: "attack", text: "DIVE", x: 1000, y: 636, size: 124 },
];

class TouchButton {
  readonly container: Phaser.GameObjects.Container;
  private readonly bg: Phaser.GameObjects.Graphics;
  private readonly label: Phaser.GameObjects.Text;
  private readonly zone: Phaser.GameObjects.Zone;
  private readonly size: number;
  private interactive = true;

  constructor(
    scene: Phaser.Scene,
    private readonly spec: ButtonSpec,
    private readonly input: TouchInput,
    private readonly onChange: () => void,
  ) {
    this.size = spec.size;
    this.container = scene.add.container(spec.x, spec.y).setName("touch-" + spec.action);
    this.bg = scene.add.graphics();
    this.label = new Label(scene, 0, 0, spec.text, "heading", COLORS.text);
    this.zone = scene.add.zone(0, 0, spec.size, spec.size).setName("touch-" + spec.action + "-hit");
    this.zone.setInteractive();
    this.container.add([this.bg, this.label, this.zone]);

    this.zone.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
      this.input.press(spec.action, pointer.id);
      this.onChange();
    });
    this.zone.on("pointerup", (pointer: Phaser.Input.Pointer) => {
      this.input.releasePointer(pointer.id);
      this.onChange();
    });
    this.zone.on("pointerout", (pointer: Phaser.Input.Pointer) => {
      this.input.releasePointer(pointer.id);
      this.onChange();
    });

    this.refresh();
  }

  refresh(): void {
    const pressed = this.input.isPressed(this.spec.action);
    drawPlate(this.bg, this.size, this.size, pressed ? "pressed" : "normal");
    this.container.setAlpha(pressed ? 1 : 0.86);
    this.label.setY(pressed ? 2 : 0);
  }

  setInteractive(enabled: boolean): void {
    if (this.interactive === enabled) return;
    this.interactive = enabled;
    if (enabled) this.zone.setInteractive();
    else this.zone.disableInteractive();
  }
}

/**
 * On-screen movement controls for touch devices. Renders four buttons above
 * the arena and feeds their state into InputManager on top of keyboard input.
 */
export class TouchControls {
  private readonly container: Phaser.GameObjects.Container;
  private readonly input = new TouchInput();
  private readonly buttons: TouchButton[] = [];
  private readonly cleanups: (() => void)[] = [];

  constructor(scene: Phaser.Scene) {
    this.container = scene.add.container(0, 0).setDepth(18).setName("touch-controls");

    for (const spec of BUTTONS) {
      const button = new TouchButton(scene, spec, this.input, () => this.refresh());
      this.container.add(button.container);
      this.buttons.push(button);
    }

    // Release even if a finger lifts outside its button / the canvas, and
    // never leave a direction held when the browser takes focus away.
    const release = (pointer: Phaser.Input.Pointer) => {
      this.input.releasePointer(pointer.id);
      this.refresh();
    };
    scene.input.on("pointerup", release);
    scene.input.on("pointerupoutside", release);
    this.cleanups.push(() => {
      scene.input.off("pointerup", release);
      scene.input.off("pointerupoutside", release);
    });

    const clear = () => this.clear();
    window.addEventListener("blur", clear);
    document.addEventListener("visibilitychange", clear);
    this.cleanups.push(() => {
      window.removeEventListener("blur", clear);
      document.removeEventListener("visibilitychange", clear);
    });
  }

  getState(): InputState {
    return this.input.getState();
  }

  setVisible(visible: boolean): void {
    this.container.setVisible(visible);
    for (const button of this.buttons) button.setInteractive(visible);
    if (!visible) this.clear();
  }

  private refresh(): void {
    for (const button of this.buttons) button.refresh();
  }

  private clear(): void {
    this.input.clear();
    this.refresh();
  }

  destroy(): void {
    for (const cleanup of this.cleanups) cleanup();
    this.cleanups.length = 0;
    this.container.destroy(true);
  }
}
