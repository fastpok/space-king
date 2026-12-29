import Phaser from "phaser";
import { KING_ANIM_SHEETS, SOLDIER_ANIM_SHEETS, WORKER_ANIM_SHEETS } from "../anims/characterAnims";
import { isTouchDevice } from "../input/device";
import { loadArena } from "../render/arena";
import { getSettings } from "../settings";
import { Button, COLORS, ensureFontsLoaded, Label, MENU_BUTTON, SPACING } from "../ui";
import { drawMenuBackdrop } from "../ui/menuBackdrop";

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
        if (!this.textures.exists(key))
          this.load.spritesheet(key, path, { frameWidth: frameW, frameHeight: frameH });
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
    const touch = isTouchDevice();
    drawMenuBackdrop(this, true);
    let selected = 0;
    let leaving = false;
    const activate = (scene: string) => {
      if (leaving) return;
      leaving = true;
      this.scene.start(scene);
    };
    const buttons = actions.map(({ label, scene }, i) => {
      const x =
        i === 0 ? cx : cx + ((i === 1 ? -1 : 1) * (MENU_BUTTON.width + SPACING.sectionGap)) / 4;
      return new Button(this, x, i === 0 ? 378 : 472, label, {
        ...(i === 0 ? MENU_BUTTON : { width: 224, height: touch ? 80 : 64, large: true }),
        variant: "secondary",
        onFocus: () => focus(i),
        onClick: () => activate(scene),
      });
    });

    function focus(index: number) {
      selected = index;
      buttons.forEach((button, i) => {
        button.setFocused(i === selected);
      });
    }
    focus(0);
    const navigate = (event: KeyboardEvent) => {
      if (event.key === "ArrowDown" || event.key === "ArrowRight")
        focus((selected + 1) % actions.length);
      if (event.key === "ArrowUp" || event.key === "ArrowLeft")
        focus((selected + actions.length - 1) % actions.length);
      if (event.key === "Enter" && !event.repeat) activate(actions[selected].scene);
    };
    window.addEventListener("keydown", navigate);
    this.events.once("shutdown", () => window.removeEventListener("keydown", navigate));
    if (touch) return;
    this.add.rectangle(cx, 690, width, 60, 0x080914, 0.94);
    this.add.rectangle(cx, 660, width, 2, 0x595c70);
    new Label(this, cx - 174, 690, "ARROWS", "button", COLORS.gold);
    new Label(this, cx - 56, 690, "Navigate");
    new Label(this, cx + 82, 690, "ENTER", "button", COLORS.gold);
    new Label(this, cx + 184, 690, "Select");
  }
}
