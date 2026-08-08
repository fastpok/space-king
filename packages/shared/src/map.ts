import { MAP_WIDTH, MAP_HEIGHT, TILE_SIZE } from "./constants.js";

const COLS = Math.floor(MAP_WIDTH / TILE_SIZE);
// ceil: 360/16 = 22.5, the extra half-row keeps the floor flush with the
// bottom edge of the screen instead of leaving an 8px gap.
const ROWS = Math.ceil(MAP_HEIGHT / TILE_SIZE);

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
      if (r >= ROWS - 4) {
        tiles[r][c] = T; // floor
      } else if ((r === ROWS - 10 || r === ROWS - 9) && c >= 5 && c <= 12) {
        tiles[r][c] = T; // left platform
      } else if ((r === ROWS - 10 || r === ROWS - 9) && c >= COLS - 13 && c <= COLS - 6) {
        tiles[r][c] = T; // right platform
      } else if ((r === ROWS - 15 || r === ROWS - 14) && c >= 3 && c <= 8) {
        tiles[r][c] = T; // upper left ledge
      } else if ((r === ROWS - 15 || r === ROWS - 14) && c >= COLS - 9 && c <= COLS - 4) {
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
