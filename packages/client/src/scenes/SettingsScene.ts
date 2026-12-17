import Phaser from "phaser";
import { menuFrame, row, section } from "../ui/menuBackdrop";
import { getSettings, setSetting, type GameSettings } from "../settings";
import { Label, Panel, ToggleRow, COLORS } from "../ui";

const rows: [keyof GameSettings, string, string][] = [
  ["showFps", "FPS COUNTER", "Show frames per second."],
  ["showServerGhost", "SERVER GHOST", "Compare your position with the server."],
  ["showHitboxes", "BODY HITBOXES", "Outline player collision boxes."],
  ["showAttackHitboxes", "ATTACK HITBOXES", "Show the reach of a dive."],
];

export class SettingsScene extends Phaser.Scene {
  constructor() {
    super("SettingsScene");
  }

  create() {
    this.children.removeAll(true);
    menuFrame(this, "SETTINGS");
    new Panel(this, 264, 372, 400, 452);
    section(this, 100, 194, "FIELD TOOLS");
    this.add.image(264, 350, "soldier-blue-idle").setScale(3);
    new Label(this, 264, 508, "Local overlays only.");
    new Label(this, 264, 542, "Saved on this device.", "body", COLORS.muted);

    new Panel(this, 852, 372, 728, 452);
    rows.forEach(([key, label, hint], i) => {
      const y = 216 + i * 104;
      if (i) row(this, 852, y - 52, 640);
      new ToggleRow(this, 852, y, label, hint, getSettings()[key], (value) => {
        setSetting(key, value);
        if (key !== "showFps") return;
        if (value) this.scene.launch("FpsScene");
        else this.scene.stop("FpsScene");
      });
    });
  }
}
