import { MAP_WIDTH, MAP_HEIGHT, TILE_SIZE } from "@slayer-king/shared";

const COLS = Math.floor(MAP_WIDTH / TILE_SIZE);
const ROWS = Math.floor(MAP_HEIGHT / TILE_SIZE);

const T = true; // solid
const _ = false; // air

export type MapData = {
  tiles: boolean[][];
  cols: number;
  rows: number;
  isSolid: (col: number, row: number) => boolean;
};

export function createTestMap(): MapData {
  const tiles: boolean[][] = [];

  for (let r = 0; r < ROWS; r++) {
    tiles[r] = [];
    for (let c = 0; c < COLS; c++) {
      if (r === ROWS - 1 || r === ROWS - 2) {
        tiles[r][c] = T; // floor
      } else if (r === ROWS - 9 && c >= 5 && c <= 10) {
        tiles[r][c] = T; // left platform
      } else if (r === ROWS - 9 && c >= COLS - 11 && c <= COLS - 6) {
        tiles[r][c] = T; // right platform
      } else if (r === ROWS - 16 && c >= 3 && c <= 6) {
        tiles[r][c] = T; // upper left ledge
      } else if (r === ROWS - 16 && c >= COLS - 7 && c <= COLS - 4) {
        tiles[r][c] = T; // upper right ledge
      } else {
        tiles[r][c] = _;
      }
    }
  }

  return {
    tiles,
    cols: COLS,
    rows: ROWS,
    isSolid(col: number, row: number): boolean {
      if (col < 0 || col >= COLS || row < 0 || row >= ROWS) return false;
      return this.tiles[row][col] === T;
    },
  };
}
