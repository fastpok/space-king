import Phaser from "phaser";
import { TILE_SIZE, type MapData } from "@slayer-king/shared";

export class MapRenderer {
  private tiles: Phaser.GameObjects.Rectangle[] = [];

  constructor(private scene: Phaser.Scene) {}

  create(map: MapData) {
    const tileColor = 0x334466;

    for (let r = 0; r < map.rows; r++) {
      for (let c = 0; c < map.cols; c++) {
        if (!map.isSolid(c, r)) continue;

        const x = c * TILE_SIZE + TILE_SIZE / 2;
        const y = r * TILE_SIZE + TILE_SIZE / 2;

        const rect = this.scene.add.rectangle(x, y, TILE_SIZE, TILE_SIZE, tileColor);
        rect.setDepth(-1);
        this.tiles.push(rect);
      }
    }
  }

  destroy() {
    for (const tile of this.tiles) {
      tile.destroy();
    }
    this.tiles = [];
  }
}
