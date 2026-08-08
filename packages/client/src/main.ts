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
  type: Phaser.AUTO,
  backgroundColor: "#1a1a2e",
  parent: document.body,
  pixelArt: true, 
  roundPixels: true,
  width: 640,
  height: 360,
  scale: {
    // NONE + MAX_ZOOM: canvas is upscaled by the largest integer factor that
    // fits the viewport (letterboxed) — fractional scaling distorts pixel art.
    mode: Phaser.Scale.NONE,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    zoom: Phaser.Scale.MAX_ZOOM,
  },
  scene: [MenuScene, BootScene, LobbyScene, GameScene, FpsScene, SettingsScene],
});

// MAX_ZOOM is only computed at boot; recompute on window resize.
window.addEventListener("resize", () => game.scale.setMaxZoom());

(window as unknown as Record<string, unknown>).__PHASER_GAME__ = game;
