import Phaser from "phaser";
import { drawMenuBackdrop } from "../ui/menuBackdrop";
import { getSettings } from "../settings";
import { KING_ANIM_SHEETS, SOLDIER_ANIM_SHEETS, WORKER_ANIM_SHEETS } from "../anims/characterAnims";
import { loadArena } from "../render/arena";
import { Button, Label, COLORS, MENU_BUTTON, SPACING, ensureFontsLoaded } from "../ui";

const teams = ["blue", "gold"] as const;
const cast = [WORKER_ANIM_SHEETS, SOLDIER_ANIM_SHEETS, KING_ANIM_SHEETS];
const actions = [
  { label: "PLAY", scene: "BootScene" },
  { label: "RULES", scene: "RulesScene" },
  { label: "SETTINGS", scene: "SettingsScene" },
];

export class MenuScene extends Phaser.Scene {
  constructor() {
    super("MenuScene");
  }

  preload() {
    loadArena(this);
    for (const team of teams) {
      for (const sheets of cast) {
        const { key, path, frameW, frameH } = sheets[team].idle;
        if (!this.textures.exists(key)) this.load.spritesheet(key, path, { frameWidth: frameW, frameHeight: frameH });
      }
    }
    if (!this.textures.exists("ui-poster")) this.load.image("ui-poster", "assets/ui/poster.png");
    if (!this.textures.exists("ui-logo")) this.load.image("ui-logo", "assets/ui/logo.png");
  }

  create() {
    this.children.removeAll(true);
    if (getSettings().showFps && !this.scene.isActive("FpsScene")) this.scene.launch("FpsScene");
    ensureFontsLoaded().then(() => {
      if (this.scene.isActive()) this.buildMenu();
    });
  }

  private buildMenu() {
    const { width } = this.scale;
    const cx = width / 2;
    drawMenuBackdrop(this, true);
    let selected = 0;
    let leaving = false;
    const activate = (scene: string) => {
      if (leaving) return;
      leaving = true;
      this.scene.start(scene);
    };
    const buttons = actions.map(({ label, scene }, i) => {
      const y = 330 + i * (MENU_BUTTON.height + SPACING.buttonGap);
      return new Button(this, cx, y, label, {
        ...MENU_BUTTON,
        variant: "secondary",
        onFocus: () => focus(i),
        onClick: () => activate(scene),
      }).setName(label);
    });

    function focus(index: number) {
      selected = index;
      buttons.forEach((button, i) => button.setFocused(i === selected));
    }
    focus(0);
    const navigate = (event: KeyboardEvent) => {
      if (event.key === "ArrowDown") focus((selected + 1) % actions.length);
      if (event.key === "ArrowUp") focus((selected + actions.length - 1) % actions.length);
      if (event.key === "Enter" && !event.repeat) activate(actions[selected].scene);
    };
    window.addEventListener("keydown", navigate);
    this.events.once("shutdown", () => window.removeEventListener("keydown", navigate));
    new Label(this, cx, 660, "UP / DOWN    •    ENTER TO SELECT", "body", COLORS.text)
      .setBackgroundColor("#090911").setPadding(16, 8);
  }
}
