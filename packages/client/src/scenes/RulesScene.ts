import Phaser from "phaser";
import { KING_KILLS_TO_WIN, RESOURCE_WIN_SCORE } from "@slayer-king/shared";
import { Button, Label, Panel, COLORS } from "../ui";

interface Section {
  heading: string;
  lines: string[];
}

const SECTIONS: Section[] = [
  {
    heading: "ROLES",
    lines: [
      "KING - flies & attacks, slow but tough. Enemies must kill your King",
      `${KING_KILLS_TO_WIN} times to win.`,
      "SOLDIER - flies & attacks, the balanced fighter.",
      "WORKER - ground-only, unarmed, gathers resources for your base.",
    ],
  },
  {
    heading: "COMBAT",
    lines: [
      "Hold JUMP to fly like a jetpack (no stamina limit).",
      "Press ATTACK to dive-strike downward with your sword.",
      "Any hit is a kill - mind your attack cooldown.",
    ],
  },
  {
    heading: "WIN CONDITIONS",
    lines: [
      `MILITARY - kill the enemy King ${KING_KILLS_TO_WIN} times.`,
      `ECONOMIC - deliver ${RESOURCE_WIN_SCORE} resources to your base`,
      "(only the King and Worker can carry them).",
    ],
  },
  {
    heading: "CONTROLS",
    lines: [
      "MOVE:         A / D  or  Arrow Keys",
      "FLY / JUMP:   W,  Space,  or  Up",
      "ATTACK:       J",
    ],
  },
];

export class RulesScene extends Phaser.Scene {
  constructor() {
    super("RulesScene");
  }

  create() {
    // Re-entering this scene previously leaked every Label/Panel/Button from
    // the last run -- same bug as GameScene's.
    this.children.removeAll(true);

    const cx = this.scale.width / 2;

    new Label(this, cx, 50, "RULES", "heading");

    const panelWidth = 1040;
    const panelHeight = 540;
    const panel = new Panel(this, cx, 100 + panelHeight / 2, panelWidth, panelHeight);
    panel.setDepth(0);

    const contentX = cx - panelWidth / 2 + 40;
    let y = 100 + 32;
    const headingGap = 26;
    const lineGap = 22;
    const sectionGap = 20;

    for (const section of SECTIONS) {
      new Label(this, contentX, y, section.heading, "body", COLORS.gold)
        .setOrigin(0, 0.5);
      y += headingGap;

      for (const line of section.lines) {
        new Label(this, contentX, y, line, "body", COLORS.text)
          .setOrigin(0, 0.5);
        y += lineGap;
      }

      y += sectionGap;
    }

    new Button(this, cx, 100 + panelHeight + 30, "BACK", {
      variant: "primary",
      onClick: () => this.scene.start("MenuScene"),
    });
  }
}
