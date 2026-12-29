import Phaser from "phaser";
import { MAP_WIDTH, MAP_HEIGHT } from "@space-king/shared";
import { MenuScene } from "./scenes/MenuScene";
import { BootScene } from "./scenes/BootScene";
import { LobbyScene } from "./scenes/LobbyScene";
import { GameScene } from "./scenes/GameScene";
import { FpsScene } from "./scenes/FpsScene";
import { SettingsScene } from "./scenes/SettingsScene";
import { RulesScene } from "./scenes/RulesScene";
import { loadSettings } from "./settings";
import { isTouchDevice } from "./input/device";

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
  scene: [MenuScene, BootScene, LobbyScene, GameScene, FpsScene, SettingsScene, RulesScene],
});

(window as unknown as Record<string, unknown>).__PHASER_GAME__ = game;
