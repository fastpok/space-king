import Phaser from "phaser";

new Phaser.Game({
  type: Phaser.WEBGL,
  backgroundColor: "#1a1a2e",
  parent: document.body,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: 1200,
    height: 800,
  },
});
