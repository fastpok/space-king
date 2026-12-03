import { MAP_WIDTH, MAP_HEIGHT, TILE_SIZE, BASE_ZONE_WIDTH } from "./constants.js";

const COLS = Math.floor(MAP_WIDTH / TILE_SIZE);
// Both MAP_WIDTH and MAP_HEIGHT divide evenly by TILE_SIZE (1280/16=80,
// 720/16=45), so floor/ceil agree here -- no fractional-row slack to worry
// about the way the old 960x540 map needed.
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

// Symmetric arena: floor + 3 mirrored platform tiers (6 platforms), each 8
// rows (~128px) above the one below. Now that movement is jetpack flight
// rather than a fixed jump arc, the 8-row spacing is no longer a jump-height
// constraint -- it's just a comfortable climb -- so a third tier fits above
// the old two. Each tier steps further inward toward the center, narrowing
// the top lane into a tighter, more contested space; left and right halves
// mirror each other around the center column.
const LEVEL_RECTS: LevelRect[] = [
  { col: 0, row: ROWS - 4, w: COLS, h: 4 }, // floor
  { col: 10, row: ROWS - 12, w: 10, h: 2 }, // lower left
  { col: COLS - 20, row: ROWS - 12, w: 10, h: 2 }, // lower right
  { col: 20, row: ROWS - 20, w: 10, h: 2 }, // upper left
  { col: COLS - 30, row: ROWS - 20, w: 10, h: 2 }, // upper right
  { col: 28, row: ROWS - 28, w: 8, h: 2 }, // top left
  { col: COLS - 36, row: ROWS - 28, w: 8, h: 2 }, // top right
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

// Top edge of the floor rect (LEVEL_RECTS[0]) in world pixels -- the base
// markers sit here and delivery requires actually touching them (see
// BASE_ZONE_HEIGHT in constants.ts and GameRoom.updateResources).
export const FLOOR_TOP_Y = (ROWS - 4) * TILE_SIZE;

export type TeamKey = "blue" | "gold";

export interface TeamBase {
  /** Center of the base delivery marker on the x axis. */
  markerX: number;
  /** Player spawn point for this team. */
  spawnX: number;
  spawnY: number;
}

const TEAM_SPAWN_INSET = 60;

// Single source of truth for team spawns and base markers. The server spawns
// players here and checks deliveries against the marker; the client draws the
// markers at the same coordinates. Keeping them together means moving a base
// only requires editing this object, not matching constants in both packages.
export const TEAM_BASES = {
  blue: {
    markerX: BASE_ZONE_WIDTH / 2,
    spawnX: TEAM_SPAWN_INSET,
    spawnY: MAP_HEIGHT / 2,
  },
  gold: {
    markerX: MAP_WIDTH - BASE_ZONE_WIDTH / 2,
    spawnX: MAP_WIDTH - TEAM_SPAWN_INSET,
    spawnY: MAP_HEIGHT / 2,
  },
} as const satisfies Record<TeamKey, TeamBase>;

export function getTeamBase(team: string): TeamBase {
  return team === "gold" ? TEAM_BASES.gold : TEAM_BASES.blue;
}

// Fixed, symmetric resource spawn points: floor center, open-air center above
// the top platform tier (flight-only), and one mirrored pair on the lower
// platforms near each team's side.
export const RESOURCE_SPAWNS: ReadonlyArray<{ x: number; y: number }> = [
  { x: 640, y: 632 },
  { x: 640, y: 232 },
  { x: 240, y: 504 },
  { x: 1040, y: 504 },
];
