import { BASE_ZONE_WIDTH, MAP_HEIGHT, MAP_WIDTH, TILE_SIZE } from "./constants.js";

const COLS = Math.floor(MAP_WIDTH / TILE_SIZE);
const ROWS = Math.ceil(MAP_HEIGHT / TILE_SIZE);

export type MapData = {
  tiles: boolean[][];
  cols: number;
  rows: number;
  isSolid: (col: number, row: number) => boolean;
};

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

// Orbital Shipyard. A worker can clear each 128px rise. Alternating
// landings leave an open central dive lane and a sheltered floor route.
const leftDocks: LevelRect[] = [
  { col: 9, row: 33, w: 12, h: 2 },
  { col: 22, row: 25, w: 12, h: 2 },
  { col: 8, row: 17, w: 12, h: 2 },
  { col: 19, row: 9, w: 12, h: 2 },
];

export const DOCKS = {
  blue: leftDocks,
  gold: leftDocks.map((rect) => ({ ...rect, col: COLS - rect.col - rect.w })),
};

const floor = { col: 0, row: ROWS - 4, w: COLS, h: 4 };
const LEVEL_RECTS = [floor, ...DOCKS.blue, ...DOCKS.gold];

function buildGrid(rects: LevelRect[], cols: number, rows: number): number[][] {
  const grid: number[][] = [];
  for (let r = 0; r < rows; r++) {
    grid[r] = new Array<number>(cols).fill(0);
  }

  for (const rect of rects) {
    for (let r = rect.row; r < rect.row + rect.h; r++) {
      grid[r].fill(1, rect.col, rect.col + rect.w);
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

export const FLOOR_TOP_Y = floor.row * TILE_SIZE;

export type TeamKey = "blue" | "gold";

export interface TeamBase {
  /** Center of the base delivery marker on the x axis. */
  markerX: number;
  /** Vertical spawn coordinate shared by both teams. */
  spawnY: number;
}

const TEAM_SPAWN_INSET = 60;

// Single source of truth for team bases and spawn metrics. The server spawns
// players via getTeamSpawn() and checks deliveries against the marker; the
// client draws the markers at the same coordinates. Keeping them together
// means moving a base only requires editing this object, not matching
// constants in both packages.
export const TEAM_BASES = {
  blue: {
    markerX: BASE_ZONE_WIDTH / 2,
    spawnY: MAP_HEIGHT / 2,
  },
  gold: {
    markerX: MAP_WIDTH - BASE_ZONE_WIDTH / 2,
    spawnY: MAP_HEIGHT / 2,
  },
} as const satisfies Record<TeamKey, TeamBase>;

export function getTeamBase(team: string): TeamBase {
  return team === "gold" ? TEAM_BASES.gold : TEAM_BASES.blue;
}

// Spawn x depends on the role hitbox width so both teams are exact mirror
// images: Blue keeps a 60px left inset, Gold keeps the same 60px right inset.
export function getTeamSpawn(team: string, width: number): { x: number; y: number } {
  const base = getTeamBase(team);
  const x = team === "gold" ? MAP_WIDTH - TEAM_SPAWN_INSET - width : TEAM_SPAWN_INSET;
  return { x, y: base.spawnY };
}

// The first two pickups share the dive lane. The rest sit on the low docks.
export const RESOURCE_SPAWNS: ReadonlyArray<{ x: number; y: number }> = [
  { x: MAP_WIDTH / 2, y: FLOOR_TOP_Y - 24 },
  { x: MAP_WIDTH / 2, y: 232 },
  ...[DOCKS.blue[0], DOCKS.gold[0]].map(({ col, row, w }) => ({
    x: (col + w / 2) * TILE_SIZE,
    y: row * TILE_SIZE - 24,
  })),
];
