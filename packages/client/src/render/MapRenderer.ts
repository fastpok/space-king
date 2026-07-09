import Phaser from "phaser";
import { TILE_SIZE, MAP_WIDTH, MAP_HEIGHT } from "@slayer-king/shared";

const COLS = Math.floor(MAP_WIDTH / TILE_SIZE);
const ROWS = Math.floor(MAP_HEIGHT / TILE_SIZE);

function getTestMapTiles(): { col: number; row: number }[] {
  const tiles: { col: number; row: number }[] = [];

  for (let c = 0; c < COLS; c++) {
    tiles.push({ col: c, row: ROWS - 1 });
    tiles.push({ col: c, row: ROWS - 2 });
  }

  for (let c = 5; c <= 10; c++) tiles.push({ col: c, row: ROWS - 9 });
  for (let c = COLS - 11; c <= COLS - 6; c++) tiles.push({ col: c, row: ROWS - 9 });
  for (let c = 3; c <= 6; c++) tiles.push({ col: c, row: ROWS - 16 });
  for (let c = COLS - 7; c <= COLS - 4; c++) tiles.push({ col: c, row: ROWS - 16 });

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
