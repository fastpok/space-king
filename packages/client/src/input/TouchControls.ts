import type Phaser from "phaser";
import { PLATE } from "../ui/theme";
import type { InputState } from "./InputManager";
import { type TouchAction, TouchInput } from "./touchInput";

interface ButtonSpec {
  action: TouchAction;
  x: number;
  y: number;
  size: number;
}

// Laid out in the 1280x720 game space, in the bottom corners so both thumbs
// can rest on the controls while the arena stays visible in the middle.
const BUTTONS: ButtonSpec[] = [
  { action: "left", x: 112, y: 612, size: 124 },
  { action: "right", x: 264, y: 612, size: 124 },
  { action: "jump", x: 1160, y: 600, size: 136 },
  { action: "attack", x: 1000, y: 636, size: 124 },
];

// 8x8 pixel-art glyphs, drawn as plates so the controls keep the game's look
// without depending on the display font having arrow characters.
const ICONS: Record<TouchAction, string[]> = {
  left: [
    "...###..",
    "..###...",
    ".###....",
    "###.....",
    "###.....",
    ".###....",
    "..###...",
    "...###..",
  ],
  right: [
    "..###...",
    "...###..",
    "....###.",
    ".....###",
    ".....###",
    "....###.",
    "...###..",
    "..###...",
  ],
  jump: [
    "...##...",
    "..####..",
    ".######.",
    "########",
    "...##...",
    "...##...",
    "...##...",
    "...##...",
  ],
  attack: [
    "...##...",
    "...##...",
    "...##...",
    "...##...",
    "########",
    ".######.",
    "..####..",
    "...##...",
  ],
};

const ICON_CELL = 8;
const ICON_GRID = 8;
const ICON_COLOR = 0xfff5dc;
const ICON_ACTIVE_COLOR = 0xffed97;

class TouchButton {
  readonly container: Phaser.GameObjects.Container;
  private readonly bg: Phaser.GameObjects.Graphics;
  private readonly icon: Phaser.GameObjects.Graphics;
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
    this.container = scene.add.container(spec.x, spec.y).setName(`touch-${spec.action}`);
    this.bg = scene.add.graphics();
    this.icon = scene.add.graphics();
    this.zone = scene.add.zone(0, 0, spec.size, spec.size).setName(`touch-${spec.action}-hit`);
    this.zone.setInteractive();
    this.container.add([this.bg, this.icon, this.zone]);

    this.zone.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
      this.input.press(spec.action, pointer.id);
      this.onChange();
    });
    this.zone.on("pointerup", (pointer: Phaser.Input.Pointer) => {
      this.input.releasePointer(pointer.id);
      this.onChange();
    });
    this.zone.on("pointerout", (pointer: Phaser.Input.Pointer) => {
      this.input.releasePointer(pointer.id, spec.action);
      this.onChange();
    });

    this.refresh();
  }

  refresh(): void {
    const pressed = this.input.isPressed(this.spec.action);
    this.drawButton(pressed);
    this.bg.setAlpha(pressed ? 0.82 : 0.45);
    this.drawIcon(pressed);
    this.icon.setAlpha(pressed ? 1 : 0.72);
  }

  private drawButton(pressed: boolean): void {
    const r = this.size / 2;
    this.bg.clear();
    this.bg.fillStyle(PLATE.shadow, 1).fillCircle(0, 3, r - 1);
    this.bg.fillStyle(pressed ? PLATE.gold : PLATE.steel, 1).fillCircle(0, 0, r - 3);
    this.bg.fillStyle(PLATE.shadow, 1).fillCircle(0, 0, r - 7);
    this.bg.fillStyle(pressed ? PLATE.crimson : PLATE.button, 1).fillCircle(0, 0, r - 10);
  }

  private drawIcon(pressed: boolean): void {
    const cells = ICONS[this.spec.action];
    const left = -(ICON_GRID * ICON_CELL) / 2;
    const top = left;
    this.icon.clear();
    this.icon.fillStyle(pressed ? ICON_ACTIVE_COLOR : ICON_COLOR, 1);
    cells.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        if (row[x] === "#") {
          this.icon.fillRect(left + x * ICON_CELL, top + y * ICON_CELL, ICON_CELL, ICON_CELL);
        }
      }
    });
  }

  setInteractive(enabled: boolean): void {
    if (this.interactive === enabled) return;
    this.interactive = enabled;
    if (enabled) this.zone.setInteractive();
    else this.zone.disableInteractive();
  }
}

/**
 * On-screen movement controls for touch devices. Renders four translucent
 * round buttons above the arena and feeds their state into InputManager on
 * top of keyboard input.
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
