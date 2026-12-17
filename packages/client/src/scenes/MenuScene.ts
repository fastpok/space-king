import Phaser from "phaser";
import { drawButtonPlate } from "../ui/buttonPlate";
import { getSettings } from "../settings";
import { KING_ANIM_SHEETS, SOLDIER_ANIM_SHEETS, WORKER_ANIM_SHEETS } from "../anims/characterAnims";
import { drawSky, loadArena } from "../render/arena";
import { Label, ensureFontsLoaded } from "../ui";

const teams = ["blue", "gold"] as const;
const cast = [
  { sheets: WORKER_ANIM_SHEETS, x: 68, y: 550 },
  { sheets: SOLDIER_ANIM_SHEETS, x: 178, y: 550 },
  { sheets: KING_ANIM_SHEETS, x: 358, y: 518 },
];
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
      for (const { sheets } of cast) {
        const { key, path, frameW, frameH } = sheets[team].idle;
        if (!this.textures.exists(key)) this.load.spritesheet(key, path, { frameWidth: frameW, frameHeight: frameH });
      }
    }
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
    drawSky(this);
    this.add.image(cx, 120, "ui-logo").setScale(2);
    new Label(this, cx, 216, "TWO KINGS. ONE PARKING SPOT.", "body", "#ffe5ad");

    for (const team of teams) {
      const flip = team === "gold";
      const side = (x: number) => flip ? width - x : x;
      this.add.image(side(128), 548, "girder").setOrigin(0.5, 0).setDisplaySize(256, 48);
      this.add.image(side(360), 516, "girder").setOrigin(0.5, 0).setDisplaySize(208, 40);
      for (const { sheets, x, y } of cast) {
        this.add.image(side(x), y, sheets[team].idle.key, 0)
          .setOrigin(0.5, 1).setScale(2).setFlipX(flip);
      }
    }

    let selected = 0;
    let leaving = false;
    const activate = (scene: string) => {
      if (leaving) return;
      leaving = true;
      this.scene.start(scene);
    };
    const buttons = actions.map(({ label, scene }, i) => {
      const y = 330 + i * 76;
      const panel = this.add.graphics({ x: cx, y });
      const text = new Label(this, cx, y - 2, label, "heading");
      const zone = this.add.zone(cx, y, 288, 64).setInteractive({ useHandCursor: true });
      zone.on("pointerover", () => focus(i));
      zone.on("pointerup", () => activate(scene));
      return { panel, text };
    });

    function focus(index: number) {
      selected = index;
      buttons.forEach(({ panel, text }, i) => {
        const active = i === selected;
        drawButtonPlate(panel, 288, 64, active);
        if (active) {
          for (const sign of [-1, 1]) {
            for (let k = 0; k < 3; k++) {
              panel.fillStyle(0xffdc65).fillRect(sign * (164 - 4 * k) - 2, -10 + k * 4, 4, 20 - k * 8);
            }
          }
        }
        text.setColor(active ? "#211533" : "#e3efff");
      });
    }
    focus(0);
    const navigate = (event: KeyboardEvent) => {
      if (event.key === "ArrowDown") focus((selected + 1) % actions.length);
      if (event.key === "ArrowUp") focus((selected + actions.length - 1) % actions.length);
      if (event.key === "Enter" && !event.repeat) activate(actions[selected].scene);
    };
    window.addEventListener("keydown", navigate);
    this.events.once("shutdown", () => window.removeEventListener("keydown", navigate));
    new Label(this, cx, 660, "UP / DOWN   •   ENTER TO SELECT", "body", "#c5d6ff");
  }
}
