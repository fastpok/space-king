import Phaser from "phaser";
import { getSettings } from "../settings";
import { Button, Label, COLORS, SPACING, BUTTON_SIZE, ensureFontsLoaded } from "../ui";

export class MenuScene extends Phaser.Scene {
  constructor() {
    super("MenuScene");
  }

  preload() {
    this.load.image("ui-button", "assets/ui/button.png");
    this.load.image("ui-button-hover", "assets/ui/button-hover.png");
    this.load.image("ui-panel", "assets/ui/panel.png");
    this.load.image("ui-logo", "assets/ui/logo.png");
  }

  create() {
    // Re-entering this scene (e.g. Lobby -> Back -> Menu) previously leaked
    // every Label/Button/image from the last run -- same bug as GameScene's.
    this.children.removeAll(true);

    if (getSettings().showFps && !this.scene.isActive("FpsScene")) {
      this.scene.launch("FpsScene");
    }

    ensureFontsLoaded().then(() => this.buildMenu());
  }

  private buildMenu() {
    const cx = this.scale.width / 2;

    this.add.image(cx, 110, "ui-logo").setOrigin(0.5);

    new Label(this, cx, 180, "2D Platformer PvP", "body", COLORS.muted);

    const buttonY = 260;
    new Button(this, cx, buttonY, "PLAY", {
      variant: "primary",
      onClick: () => this.scene.start("BootScene"),
    });

    new Button(this, cx, buttonY + BUTTON_SIZE.height + SPACING.buttonGap, "RULES", {
      variant: "secondary",
      onClick: () => this.scene.start("RulesScene"),
    });

    new Button(this, cx, buttonY + 2 * (BUTTON_SIZE.height + SPACING.buttonGap), "SETTINGS", {
      variant: "secondary",
      onClick: () => this.scene.start("SettingsScene"),
    });

    new Label(this, cx, 500, "Made with Phaser 4 + Colyseus", "caption");
  }
}
