import Phaser from "phaser";
import { type Component, type ComponentConfig, PhaserObject } from "./vendor";

export type UiImageConfig = ComponentConfig & {
  texture: string;
  scale?: number;
};

/** A PixUI component wrapping a `Phaser.GameObjects.Image`. */
export class UiImage extends PhaserObject<Phaser.GameObjects.Image> {
  constructor(parent: Component, cfg: UiImageConfig) {
    const { texture, scale = 1, ...layout } = cfg;
    super(
      parent,
      (scene) => new Phaser.GameObjects.Image(scene, 0, 0, texture).setScale(scale),
      layout,
    );
    this.node.setIntrinsicSize(() => ({
      width: this.internal.displayWidth,
      height: this.internal.displayHeight,
    }));
  }
}
