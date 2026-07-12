import Phaser from "phaser";
import { MenuScene } from "./scenes/MenuScene";
import { BootScene } from "./scenes/BootScene";
import { LobbyScene } from "./scenes/LobbyScene";
import { GameScene } from "./scenes/GameScene";
import { FpsScene } from "./scenes/FpsScene";
import { SettingsScene } from "./scenes/SettingsScene";
import { loadSettings } from "./settings";

loadSettings();

const game = new Phaser.Game({
  type: Phaser.WEBGL,
  backgroundColor: "#1a1a2e",
  parent: document.body,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: 1184,
    height: 800,
  },
  scene: [MenuScene, BootScene, LobbyScene, GameScene, FpsScene, SettingsScene],
});

(window as unknown as Record<string, unknown>).__PHASER_GAME__ = game;
