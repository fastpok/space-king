import Phaser from "phaser";
import { TILE_SIZE, type MapData } from "@slayer-king/shared";

// PixelLab sidescroller tileset (4x4 grid, index = row*4+col), frames chosen by
// sampling the actual pixels: a clean opaque dirt-fill tile, a grass-band tile, and a
// vertical dirt-column edge tile (transparent margin on one side — used as-is for
// left edges, horizontally flipped for right edges).
const FILL = 6;
// Frame 3's green band sits in its lower half (rows 8-13) with a transparent top and a
// dirt bottom — it's meant to be stamped in the air cell above the ground, not on the
// ground row itself, so the grass reads as sitting on the surface.
const TOP = 3;
const EDGE = 1;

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

        const topOpen = !isSolidAt(map, c, r - 1);
        if (topOpen) {
          fillLayer.putTileAt(FILL, c, r);
          if (r - 1 >= 0) grassLayer.putTileAt(TOP, c, r - 1);
        } else if (!isSolidAt(map, c - 1, r)) {
          fillLayer.putTileAt(EDGE, c, r);
        } else if (!isSolidAt(map, c + 1, r)) {
          const tile = fillLayer.putTileAt(EDGE, c, r);
          if (tile) tile.flipX = true;
        } else {
          fillLayer.putTileAt(FILL, c, r);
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
