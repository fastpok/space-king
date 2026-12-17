import Phaser from "phaser";
import { KING_KILLS_TO_WIN, RESOURCE_WIN_SCORE } from "@space-king/shared";
import { drawMenuBackdrop } from "../ui/menuBackdrop";
import { Button, Label, Panel, COLORS } from "../ui";

const roles = [
  ["king", "Fly, dive and deliver.", "Keep your crown."],
  ["soldier", "Fly and dive.", "Protect your king."],
  ["worker", "Jump and deliver.", "Avoid sharp objects."],
] as const;

export class RulesScene extends Phaser.Scene {
  constructor() {
    super("RulesScene");
  }

  create() {
    this.children.removeAll(true);
    drawMenuBackdrop(this);
    const cx = this.scale.width / 2;
    new Label(this, cx, 62, "RULES", "title");
    new Label(this, cx, 112,
      `Defeat the enemy king ${KING_KILLS_TO_WIN} times or bring ${RESOURCE_WIN_SCORE} crystals to your base.`, "body");
    roles.forEach(([role, abilities, tip], i) => {
      const x = cx + (i - 1) * 366;
      new Panel(this, x, 292, 338, 266);
      new Label(this, x, 200, role.toUpperCase(), "heading");
      this.add.image(x - 60, 312, `${role}-blue-idle`).setOrigin(0.5, 1);
      this.add.image(x + 60, 312, `${role}-gold-idle`).setOrigin(0.5, 1).setFlipX(true);
      new Label(this, x, 350, abilities, "body");
      new Label(this, x, 382, tip, "body", COLORS.muted);
    });
    new Label(this, cx, 478, "CONTROLS", "heading");
    new Label(this, cx, 526, "A / D   Move       W / SPACE   Jump or hold to fly       J   Dive", "body");
    new Label(this, cx, 564, "Strike from above. One hit is enough.", "body", COLORS.muted);
    new Button(this, cx, 646, "BACK", {
      onClick: () => this.scene.start("MenuScene"),
    });
  }
}
