import Phaser from "phaser";
import { drawPlate, type PlateSurface } from "../buttonPlate";
import { Component, type ComponentConfig } from "./vendor";

export type PlateConfig = ComponentConfig & {
  surface?: PlateSurface;
};

/** A layout-driven procedural plate backed by the game's existing `drawPlate`. */
export class Plate extends Component {
  private readonly graphics: Phaser.GameObjects.Graphics;
  private surface: PlateSurface;

  constructor(parent: Component, cfg: PlateConfig = {}) {
    const { surface = "panel", ...layout } = cfg;
    super(parent, layout);
    this.surface = surface;
    this.graphics = new Phaser.GameObjects.Graphics(parent.displayHost.scene!);
    parent.displayHost.add(this.graphics);
    this.graphics.setVisible(this.visible);
    this.node.onLayout = (rect, depth) => {
      this.graphics.setPosition(rect.x + rect.width / 2, rect.y + rect.height / 2).setDepth(depth);
      drawPlate(this.graphics, rect.width, rect.height, this.surface);
    };
  }

  setSurface(surface: PlateSurface): void {
    if (this.surface === surface) return;
    this.surface = surface;
    const rect = this.node.rect;
    if (rect.width > 0 && rect.height > 0) {
      drawPlate(this.graphics, rect.width, rect.height, this.surface);
    }
  }

  setAlpha(alpha: number): void {
    this.graphics.setAlpha(alpha);
  }

  protected onVisibilityChange(visible: boolean): void {
    this.graphics.setVisible(visible);
  }

  protected onDestroy(): void {
    this.graphics.destroy();
  }
}
