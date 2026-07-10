import Phaser from "phaser";
import { TILE_SIZE, createTestMap } from "@slayer-king/shared";

function getTestMapTiles(): { col: number; row: number }[] {
  const map = createTestMap();
  const tiles: { col: number; row: number }[] = [];

  for (let r = 0; r < map.rows; r++) {
    for (let c = 0; c < map.cols; c++) {
      if (map.isSolid(c, r)) tiles.push({ col: c, row: r });
    }
  }

  return tiles;
}

export class MapRenderer {
  private tiles: Phaser.GameObjects.Rectangle[] = [];

  constructor(private scene: Phaser.Scene) {}

  create() {
    const tileColor = 0x334466;

    for (const { col, row } of getTestMapTiles()) {
      const x = col * TILE_SIZE + TILE_SIZE / 2;
      const y = row * TILE_SIZE + TILE_SIZE / 2;

      const rect = this.scene.add.rectangle(x, y, TILE_SIZE, TILE_SIZE, tileColor);
      rect.setDepth(-1);
      this.tiles.push(rect);
    }
  }

  destroy() {
    for (const tile of this.tiles) {
      tile.destroy();
    }
    this.tiles = [];
  }
}
