import { MAP_WIDTH, MAP_HEIGHT, TILE_SIZE } from "./constants.js";

const COLS = Math.floor(MAP_WIDTH / TILE_SIZE);
// ceil: 540/16 = 33.75, the extra half-row keeps the floor flush with the
// bottom edge of the screen instead of leaving an 8px gap.
const ROWS = Math.ceil(MAP_HEIGHT / TILE_SIZE);

export type MapData = {
  tiles: boolean[][];
  cols: number;
  rows: number;
  isSolid: (col: number, row: number) => boolean;
};

// Tile gids (Tiled convention: 0 = air, 1+ = tiles).
export const TILE_GRASS = 1;
export const TILE_DIRT = 2;
export const TILE_DIRT_ALT = 3;

export interface LevelRect {
  col: number;
  row: number;
  w: number;
  h: number;
}

export interface LevelMap {
  grid: number[][];
  cols: number;
  rows: number;
}

// Symmetric arena: floor + 4 platforms evenly spaced up the full height.
// Lower pair sits 8 rows (~128px) above the floor, upper pair 8 rows above
// that — both within the ~9-row max jump. Upper platforms step inward toward
// the center; left and right halves mirror each other.
const LEVEL_RECTS: LevelRect[] = [
  { col: 0, row: ROWS - 4, w: COLS, h: 4 }, // floor
  { col: 6, row: ROWS - 12, w: 8, h: 2 }, // lower left
  { col: COLS - 14, row: ROWS - 12, w: 8, h: 2 }, // lower right
  { col: 14, row: ROWS - 20, w: 8, h: 2 }, // upper left
  { col: COLS - 22, row: ROWS - 20, w: 8, h: 2 }, // upper right
];

function buildGrid(rects: LevelRect[], cols: number, rows: number): number[][] {
  const grid: number[][] = [];
  for (let r = 0; r < rows; r++) {
    grid[r] = new Array<number>(cols).fill(0);
  }

  for (const rect of rects) {
    for (let r = rect.row; r < rect.row + rect.h; r++) {
      for (let c = rect.col; c < rect.col + rect.w; c++) {
        grid[r][c] = r === rect.row ? TILE_GRASS : (c + r) % 2 === 0 ? TILE_DIRT : TILE_DIRT_ALT;
      }
    }
  }

  return grid;
}

export function buildLevelMap(rects: LevelRect[], cols: number, rows: number): LevelMap {
  return { grid: buildGrid(rects, cols, rows), cols, rows };
}

export function createMapData(level: LevelMap): MapData {
  const tiles = level.grid.map((row) => row.map((gid) => gid !== 0));
  return {
    tiles,
    cols: level.cols,
    rows: level.rows,
    isSolid(col: number, row: number): boolean {
      if (col < 0 || col >= this.cols || row < 0 || row >= this.rows) return false;
      return this.tiles[row][col];
    },
  };
}

export const LEVEL_MAP: LevelMap = buildLevelMap(LEVEL_RECTS, COLS, ROWS);

export const LEVEL_MAP_DATA: MapData = createMapData(LEVEL_MAP);
