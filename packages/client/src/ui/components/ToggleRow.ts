import Phaser from "phaser";
import { COLORS, PLATE } from "../theme";
import { Label } from "./Label";

export class ToggleRow extends Phaser.GameObjects.Container {
  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    label: string,
    hint: string,
    initial: boolean,
    onToggle: (value: boolean) => void,
  ) {
    super(scene, x, y);
    const bg = scene.add.rectangle(0, 0, 688, 94, PLATE.button, 0);
    const title = new Label(scene, -320, -14, label, "body").setOrigin(0, 0.5);
    const description = new Label(scene, -320, 16, hint, "body", COLORS.muted).setOrigin(0, 0.5);
    const track = scene.add.rectangle(288, 0, 64, 30, PLATE.steel);
    const knob = scene.add.rectangle(0, 0, 22, 22, PLATE.shine);
    const state = new Label(scene, 236, 0, "", "button").setOrigin(1, 0.5);
    const render = (on: boolean) => {
      state.setText(on ? "ON" : "OFF").setColor(on ? COLORS.gold : COLORS.dim);
      track.setFillStyle(on ? PLATE.crimson : PLATE.steel);
      knob.setX(on ? 305 : 271).setFillStyle(on ? PLATE.shine : PLATE.edge);
    };
    let value = initial;
    render(value);
    this.add([bg, title, description, track, knob, state]);
    this.setSize(688, 94).setInteractive({ useHandCursor: true });
    this.on("pointerover", () => bg.setAlpha(1));
    this.on("pointerout", () => bg.setAlpha(0));
    this.on("pointerup", () => {
      value = !value;
      render(value);
      onToggle(value);
    });
    scene.add.existing(this);
  }
}
