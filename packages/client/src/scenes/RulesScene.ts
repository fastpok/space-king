import { KING_KILLS_TO_WIN, RESOURCE_WIN_SCORE } from "@space-king/shared";
import Phaser from "phaser";
import { isTouchDevice } from "../input/device";
import { COLORS, Label, Panel } from "../ui";
import { menuFrame, row, section } from "../ui/menuBackdrop";

const roles = [
  ["king", "Fly, dive and carry crystals.", "Stay alive to deny kills."],
  ["soldier", "Fly and dive.", "Guard your king from above."],
  ["worker", "Jump and carry crystals.", "Bring them home to score."],
] as const;

export class RulesScene extends Phaser.Scene {
  constructor() {
    super("RulesScene");
  }

  create() {
    this.children.removeAll(true);
    menuFrame(this, "HOW TO PLAY");
    new Panel(this, 380, 372, 632, 452);
    section(this, 96, 190, "ROLES");
    roles.forEach(([role, ability, tip], i) => {
      const y = 276 + i * 116;
      row(this, 380, y - 58, 568);
      this.add.image(144, y, `${role}-blue-idle`);
      this.add.image(244, y, `${role}-gold-idle`).setFlipX(true);
      new Label(this, 316, y - 30, role.toUpperCase(), "body", COLORS.secondary).setOrigin(0, 0.5);
      new Label(this, 316, y, ability).setOrigin(0, 0.5);
      new Label(this, 316, y + 26, tip, "body", COLORS.muted).setOrigin(0, 0.5);
    });
    new Panel(this, 968, 240, 496, 188);
    section(this, 752, 190, "WIN EITHER WAY");
    this.add.image(786, 242, "king-gold-idle").setScale(0.6);
    this.add.image(786, 294, "resource-gem").setDisplaySize(32, 32);
    new Label(this, 830, 242, `Kill the enemy king ${KING_KILLS_TO_WIN} times.`).setOrigin(0, 0.5);
    new Label(this, 830, 294, `Deliver ${RESOURCE_WIN_SCORE} crystals.`).setOrigin(0, 0.5);
    new Panel(this, 968, 476, 496, 244);
    section(this, 752, 394, "CONTROLS");
    const controls = isTouchDevice()
      ? [
          ["LEFT / RIGHT", "Move"],
          ["JUMP", "Jump or hold to fly"],
          ["DIVE", "Dive from above"],
        ]
      : [
          ["A / D", "Move"],
          ["W / SPACE", "Jump or hold to fly"],
          ["J", "Dive from above"],
        ];
    controls.forEach(([key, action], i) => {
      const y = 448 + i * 50;
      new Label(this, 812, y, key, "button", COLORS.secondary)
        .setBackgroundColor("#272e47")
        .setPadding(10, 6);
      new Label(this, 902, y, action).setOrigin(0, 0.5);
    });
  }
}
