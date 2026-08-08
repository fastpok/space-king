import Phaser from "phaser";
import { TILE_SIZE, type MapData } from "@slayer-king/shared";

// PixelLab sidescroller tileset (4x4 grid, index = row*4+col): a plain dirt-fill
// tile and a grass-topped tile, picked by eye from the generated set.
const FILL = 10;
const TOP = 5;

function isSolidAt(map: MapData, col: number, row: number): boolean {
  if (col < 0 || col >= map.cols || row < 0 || row >= map.rows) return false;
  return map.isSolid(col, row);
}

export class MapRenderer {
  private tilemap?: Phaser.Tilemaps.Tilemap;
  private fillLayer?: Phaser.Tilemaps.TilemapLayer;
  private grassLayer?: Phaser.Tilemaps.TilemapLayer;

  constructor(private scene: Phaser.Scene) {}

  create(map: MapData) {
    const tilemap = this.scene.make.tilemap({
      tileWidth: TILE_SIZE,
      tileHeight: TILE_SIZE,
      width: map.cols,
      height: map.rows,
    });
    const tileset = tilemap.addTilesetImage("tiles", "tiles", TILE_SIZE, TILE_SIZE)!;

    const fillLayer = tilemap.createBlankLayer(
      "fill",
      tileset,
      0,
      0,
      map.cols,
      map.rows,
      TILE_SIZE,
      TILE_SIZE,
    )!;
    const grassLayer = tilemap.createBlankLayer(
      "grass",
      tileset,
      0,
      0,
      map.cols,
      map.rows,
      TILE_SIZE,
      TILE_SIZE,
    )!;
    fillLayer.setDepth(-1.4);
    grassLayer.setDepth(-1.3);

    for (let r = 0; r < map.rows; r++) {
      for (let c = 0; c < map.cols; c++) {
        if (!map.isSolid(c, r)) continue;

        fillLayer.putTileAt(FILL, c, r);

        if (!isSolidAt(map, c, r - 1)) {
          grassLayer.putTileAt(TOP, c, r);
        }
      }
    }

    this.tilemap = tilemap;
    this.fillLayer = fillLayer;
    this.grassLayer = grassLayer;
  }

  destroy() {
    this.fillLayer?.destroy();
    this.grassLayer?.destroy();
    this.tilemap?.destroy();
    this.fillLayer = undefined;
    this.grassLayer = undefined;
    this.tilemap = undefined;
  }
}
