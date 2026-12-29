import { MAP_HEIGHT, MAP_WIDTH } from "@space-king/shared";
import Phaser from "phaser";
import { isTouchDevice } from "./input/device";
import { BootScene } from "./scenes/BootScene";
import { FpsScene } from "./scenes/FpsScene";
import { GameScene } from "./scenes/GameScene";
import { HudScene } from "./scenes/HudScene";
import { LobbyScene } from "./scenes/LobbyScene";
import { MenuScene } from "./scenes/MenuScene";
import { RulesScene } from "./scenes/RulesScene";
import { SettingsScene } from "./scenes/SettingsScene";
import { loadSettings } from "./settings";

loadSettings();
if (isTouchDevice()) document.documentElement.classList.add("touch-device");

const game = new Phaser.Game({
  type: Phaser.AUTO,
  backgroundColor: "#1a1a2e",
  parent: document.body,
  pixelArt: true,
  roundPixels: true,
  disableContextMenu: true,
  input: {
    // Four touch pointers: move, jump/fly and dive can be held at once.
    activePointers: 4,
  },
  width: MAP_WIDTH,
  height: MAP_HEIGHT,
  scale: {
    // FIT: canvas scales (fractionally, if needed) to the largest size that
    // fits the window while preserving MAP_WIDTH:MAP_HEIGHT's aspect ratio,
    // letterboxing only the mismatched axis. Recomputes on window resize.
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  // FpsScene is last so it renders above every menu/game scene.
  scene: [
    MenuScene,
    BootScene,
    LobbyScene,
    GameScene,
    HudScene,
    SettingsScene,
    RulesScene,
    FpsScene,
  ],
});

(window as unknown as Record<string, unknown>).__PHASER_GAME__ = game;
