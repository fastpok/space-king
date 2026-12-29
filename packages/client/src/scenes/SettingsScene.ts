import Phaser from "phaser";
import { isTouchDevice } from "../input/device";
import { type GameSettings, getSettings, setSetting } from "../settings";
import { COLORS } from "../ui";
import { menuFrame } from "../ui/menuBackdrop";
import {
  Container,
  createUiMount,
  Plate,
  PlateButton,
  PlateToggleRow,
  Rectangle,
  UiText,
} from "../ui/pixui";
import { PLATE } from "../ui/theme";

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
    const back = () => this.scene.start("MenuScene");
    menuFrame(this, "SETTINGS", back, { backButton: false });
    const mount = createUiMount(this);

    mount.add(Plate, { left: 64, top: 146, width: 400, height: 452, surface: "panel" });
    mount.add(Plate, { left: 488, top: 146, width: 728, height: 452, surface: "panel" });

    mount.add(UiText, {
      left: 100,
      top: 180,
      text: "FIELD TOOLS",
      variant: "heading",
      color: COLORS.gold,
    });
    this.add.image(264, 350, "soldier-blue-idle").setScale(3).setDepth(1000);

    const notes = mount.add(Container, {
      left: 64,
      top: 498,
      width: 400,
      height: 88,
      direction: "column",
      alignItems: "center",
      gap: 15,
    });
    notes.add(UiText, { text: "Local overlays only.", variant: "body" });
    notes.add(UiText, { text: "Saved on this device.", variant: "body", color: COLORS.muted });

    rows.forEach(([key, label, hint], i) => {
      const y = 216 + i * 104;
      if (i) {
        mount.add(Rectangle, {
          left: 532,
          top: y - 53,
          width: 640,
          height: 2,
          fillColor: PLATE.steel,
        });
      }
      mount.add(PlateToggleRow, {
        left: 508,
        top: y - 47,
        label,
        hint,
        checked: getSettings()[key],
        onToggle: (value) => {
          setSetting(key, value);
          if (key !== "showFps") return;
          if (value) this.scene.launch("FpsScene");
          else this.scene.stop("FpsScene");
        },
      });
    });

    const touch = isTouchDevice();
    const backHeight = touch ? 72 : 44;
    mount.add(PlateButton, {
      left: 64,
      top: 656 - backHeight / 2,
      width: 184,
      height: backHeight,
      large: touch,
      variant: "secondary",
      text: "<  BACK",
      onClick: back,
    });
  }
}
