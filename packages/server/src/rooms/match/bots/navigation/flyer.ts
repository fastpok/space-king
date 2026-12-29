import {
  type EntityBody,
  MAP_HEIGHT,
  MAP_WIDTH,
  MAX_ASCEND_SPEED,
  MAX_FALL_SPEED,
  type MapData,
  type PhysicsInput,
  TILE_SIZE,
} from "@space-king/shared";

interface Point {
  x: number;
  y: number;
}

interface FlyerGrid {
  cols: number;
  rows: number;
  free: Uint8Array;
}

const IDLE_INPUT: PhysicsInput = {
  left: false,
  right: false,
  jump: false,
  attack: false,
};

const GOAL_REPLAN_DISTANCE = 28;
const PLAN_COOLDOWN_MS = 140;
const WAYPOINT_REACH = 5;
const STUCK_SAMPLE_MS = 500;
const STUCK_DISTANCE = 3;
const NUDGE_MS = 260;

// Cache one free-cell grid per map and role hitbox size. The map is static, so
// A* only needs a single O(rows*cols) clearance pass instead of re-checking
// tile boxes for every neighbor expansion.
const gridCache = new WeakMap<MapData, Map<number, FlyerGrid>>();

function getFlyerGrid(map: MapData, width: number, height: number): FlyerGrid {
  let bySize = gridCache.get(map);
  if (!bySize) {
    bySize = new Map();
    gridCache.set(map, bySize);
  }
  const key = Math.round(width) * 1000 + Math.round(height);
  const cached = bySize.get(key);
  if (cached) return cached;

  const cols = map.cols;
  const rows = map.rows;
  const free = new Uint8Array(cols * rows);
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const cx = (col + 0.5) * TILE_SIZE;
      const cy = (row + 0.5) * TILE_SIZE;
      free[row * cols + col] = isFreeBodyCenter(map, cx, cy, width, height, 1) ? 1 : 0;
    }
  }
  const grid = { cols, rows, free };
  bySize.set(key, grid);
  return grid;
}

// A body center is free when its AABB does not overlap any solid tile. The
// extra margin keeps path nodes away from platform edges so waypoint steering
// tolerance can't clip a corner.
export function isFreeBodyCenter(
  map: MapData,
  cx: number,
  cy: number,
  width: number,
  height: number,
  margin = 0,
): boolean {
  const left = cx - width / 2 - margin;
  const right = cx + width / 2 + margin;
  const top = cy - height / 2 - margin;
  const bottom = cy + height / 2 + margin;
  if (left < 0 || top < 0 || right > MAP_WIDTH || bottom > MAP_HEIGHT) return false;

  const colStart = Math.floor(left / TILE_SIZE);
  const colEnd = Math.floor((right - 0.0001) / TILE_SIZE);
  const rowStart = Math.floor(top / TILE_SIZE);
  const rowEnd = Math.floor((bottom - 0.0001) / TILE_SIZE);
  for (let row = rowStart; row <= rowEnd; row++) {
    for (let col = colStart; col <= colEnd; col++) {
      if (map.isSolid(col, row)) return false;
    }
  }
  return true;
}

/**
 * Tile-grid A* navigator for flying roles (King/Soldier). It only produces
 * PhysicsInput; all motion still goes through the shared deterministic
 * `stepBody`.
 */
export class FlyerNavigator {
  private hasGoal = false;
  private goalX = 0;
  private goalY = 0;
  private path: Point[] = [];
  private pathIndex = 0;
  private plannedX = Number.NaN;
  private plannedY = Number.NaN;
  private planCooldownMs = 0;

  private sampleMs = 0;
  private lastSampleX = Number.NaN;
  private lastSampleY = Number.NaN;
  private nudgeMs = 0;
  private nudgeTarget: Point | null = null;
  private nudgeSign = 1;

  reset(): void {
    this.hasGoal = false;
    this.path = [];
    this.pathIndex = 0;
    this.plannedX = Number.NaN;
    this.plannedY = Number.NaN;
    this.planCooldownMs = 0;
    this.sampleMs = 0;
    this.lastSampleX = Number.NaN;
    this.lastSampleY = Number.NaN;
    this.nudgeMs = 0;
    this.nudgeTarget = null;
  }

  setGoal(x: number, y: number): void {
    this.hasGoal = true;
    this.goalX = x;
    this.goalY = y;
  }

  tick(body: EntityBody, map: MapData, dtMs: number): PhysicsInput {
    if (!this.hasGoal) return { ...IDLE_INPUT };

    this.planCooldownMs = Math.max(0, this.planCooldownMs - dtMs);
    const cx = body.x + body.width / 2;
    const cy = body.y + body.height / 2;

    if (this.nudgeMs > 0) {
      this.nudgeMs -= dtMs;
      if (this.nudgeTarget && this.nudgeMs > 0) {
        return steer(body, this.nudgeTarget);
      }
      this.nudgeTarget = null;
      this.path = [];
      this.pathIndex = 0;
      this.planCooldownMs = 0;
    }

    const goalMoved =
      !Number.isFinite(this.plannedX) ||
      Math.hypot(this.goalX - this.plannedX, this.goalY - this.plannedY) > GOAL_REPLAN_DISTANCE;
    if ((this.path.length === 0 || goalMoved) && this.planCooldownMs <= 0) {
      this.planPath(body, map);
    }

    // Advance through waypoints that are already within reach.
    while (this.pathIndex < this.path.length) {
      const wp = this.path[this.pathIndex];
      if (Math.hypot(wp.x - cx, wp.y - cy) <= WAYPOINT_REACH) {
        this.pathIndex++;
      } else {
        break;
      }
    }

    const target =
      this.pathIndex < this.path.length
        ? this.path[this.pathIndex]
        : { x: this.goalX, y: this.goalY };

    const farFromGoal = Math.hypot(this.goalX - cx, this.goalY - cy) > 16;
    if (farFromGoal) {
      if (!Number.isFinite(this.lastSampleX)) {
        this.lastSampleX = cx;
        this.lastSampleY = cy;
      }
      this.sampleMs += dtMs;
      if (this.sampleMs >= STUCK_SAMPLE_MS) {
        const moved = Math.hypot(cx - this.lastSampleX, cy - this.lastSampleY);
        this.sampleMs = 0;
        this.lastSampleX = cx;
        this.lastSampleY = cy;
        if (moved < STUCK_DISTANCE) {
          this.startNudge(body, map, cx, cy);
          if (this.nudgeTarget) return steer(body, this.nudgeTarget);
        }
      }
    } else {
      this.sampleMs = 0;
      this.lastSampleX = cx;
      this.lastSampleY = cy;
    }

    return steer(body, target);
  }

  private startNudge(body: EntityBody, map: MapData, cx: number, cy: number): void {
    const offsets: Point[] = [
      { x: 0, y: this.nudgeSign * TILE_SIZE * 3 },
      { x: 0, y: -this.nudgeSign * TILE_SIZE * 3 },
      { x: this.nudgeSign * TILE_SIZE * 3, y: 0 },
      { x: -this.nudgeSign * TILE_SIZE * 3, y: 0 },
    ];
    this.nudgeSign *= -1;
    for (const offset of offsets) {
      const x = Math.max(body.width / 2, Math.min(MAP_WIDTH - body.width / 2, cx + offset.x));
      const y = Math.max(body.height / 2, Math.min(MAP_HEIGHT - body.height / 2, cy + offset.y));
      if (isFreeBodyCenter(map, x, y, body.width, body.height, 0)) {
        this.nudgeTarget = { x, y };
        this.nudgeMs = NUDGE_MS;
        return;
      }
    }
    // No free nudge spot -- just force a new path on the next tick.
    this.path = [];
    this.pathIndex = 0;
    this.planCooldownMs = 0;
  }

  private planPath(body: EntityBody, map: MapData): void {
    const cx = body.x + body.width / 2;
    const cy = body.y + body.height / 2;
    this.plannedX = this.goalX;
    this.plannedY = this.goalY;
    this.planCooldownMs = PLAN_COOLDOWN_MS;

    const grid = getFlyerGrid(map, body.width, body.height);
    const start = nearestFreeNode(map, grid, cx, cy, body.width, body.height);
    const goal = nearestFreeNode(map, grid, this.goalX, this.goalY, body.width, body.height);
    if (!start || !goal) {
      this.path = [{ x: this.goalX, y: this.goalY }];
      this.pathIndex = 0;
      return;
    }

    const nodeCenters = aStar(grid, start, goal);
    if (!nodeCenters) {
      this.path = [{ x: this.goalX, y: this.goalY }];
      this.pathIndex = 0;
      return;
    }

    this.path = nodeCenters;
    const last = nodeCenters[nodeCenters.length - 1];
    if (
      isFreeBodyCenter(map, this.goalX, this.goalY, body.width, body.height, 0) &&
      (!last || Math.hypot(last.x - this.goalX, last.y - this.goalY) > 2)
    ) {
      this.path.push({ x: this.goalX, y: this.goalY });
    }
    this.pathIndex = 0;
  }
}

function steer(body: EntityBody, target: Point): PhysicsInput {
  const cx = body.x + body.width / 2;
  const cy = body.y + body.height / 2;
  const dx = target.x - cx;
  const dy = target.y - cy;

  const desiredVy = Math.max(-MAX_ASCEND_SPEED, Math.min(MAX_FALL_SPEED, dy * 5));
  let jump: boolean;
  if (body.vy > desiredVy + 12) jump = true;
  else if (body.vy < desiredVy - 12) jump = false;
  else jump = body.vy > desiredVy;

  return {
    left: dx < -2.5,
    right: dx > 2.5,
    jump,
    attack: false,
  };
}

function nearestFreeNode(
  map: MapData,
  grid: FlyerGrid,
  x: number,
  y: number,
  width: number,
  height: number,
): { col: number; row: number } | null {
  const { cols, rows } = grid;
  const baseCol = Math.max(0, Math.min(cols - 1, Math.floor(x / TILE_SIZE)));
  const baseRow = Math.max(0, Math.min(rows - 1, Math.floor(y / TILE_SIZE)));

  // Fast path: the requested point itself sits in a free cell (and is a valid
  // body center there).
  if (grid.free[baseRow * cols + baseCol] && isFreeBodyCenter(map, x, y, width, height, 1)) {
    return { col: baseCol, row: baseRow };
  }

  for (let radius = 1; radius <= 12; radius++) {
    let best: { col: number; row: number; dist: number } | null = null;
    for (let row = baseRow - radius; row <= baseRow + radius; row++) {
      if (row < 0 || row >= rows) continue;
      for (let col = baseCol - radius; col <= baseCol + radius; col++) {
        if (col < 0 || col >= cols) continue;
        if (!grid.free[row * cols + col]) continue;
        const cx = (col + 0.5) * TILE_SIZE;
        const cy = (row + 0.5) * TILE_SIZE;
        const dist = Math.hypot(cx - x, cy - y);
        if (best && dist >= best.dist) continue;
        best = { col, row, dist };
      }
    }
    if (best) return { col: best.col, row: best.row };
  }
  return null;
}

function aStar(
  grid: FlyerGrid,
  start: { col: number; row: number },
  goal: { col: number; row: number },
): Point[] | null {
  const { cols, rows, free } = grid;
  const total = cols * rows;
  const startId = start.row * cols + start.col;
  const goalId = goal.row * cols + goal.col;
  if (startId === goalId) {
    return [{ x: (goal.col + 0.5) * TILE_SIZE, y: (goal.row + 0.5) * TILE_SIZE }];
  }

  const gScore = new Float64Array(total);
  gScore.fill(Number.POSITIVE_INFINITY);
  const cameFrom = new Int32Array(total);
  cameFrom.fill(-1);
  const closed = new Uint8Array(total);

  const open = new MinHeap();
  gScore[startId] = 0;
  open.push(startId, heuristic(start.col, start.row, goal.col, goal.row));

  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ] as const;

  while (open.size > 0) {
    const current = open.pop();
    if (current === undefined) break;
    if (closed[current]) continue;
    closed[current] = 1;
    if (current === goalId) {
      const points: Point[] = [];
      let cursor = current;
      while (cursor !== -1) {
        const col = cursor % cols;
        const row = Math.floor(cursor / cols);
        points.push({ x: (col + 0.5) * TILE_SIZE, y: (row + 0.5) * TILE_SIZE });
        cursor = cameFrom[cursor];
      }
      points.reverse();
      return points;
    }

    const col = current % cols;
    const row = Math.floor(current / cols);
    for (const [dc, dr] of dirs) {
      const nc = col + dc;
      const nr = row + dr;
      if (nc < 0 || nc >= cols || nr < 0 || nr >= rows) continue;
      const neighbor = nr * cols + nc;
      if (closed[neighbor]) continue;
      if (!free[neighbor]) continue;
      const tentative = gScore[current] + 1;
      if (tentative < gScore[neighbor]) {
        gScore[neighbor] = tentative;
        cameFrom[neighbor] = current;
        open.push(neighbor, tentative + heuristic(nc, nr, goal.col, goal.row));
      }
    }
  }
  return null;
}

function heuristic(col: number, row: number, goalCol: number, goalRow: number): number {
  return Math.abs(col - goalCol) + Math.abs(row - goalRow);
}

class MinHeap {
  private readonly ids: number[] = [];
  private readonly costs: number[] = [];

  get size(): number {
    return this.ids.length;
  }

  push(id: number, cost: number): void {
    this.ids.push(id);
    this.costs.push(cost);
    let i = this.ids.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.costs[parent] <= this.costs[i]) break;
      this.swap(parent, i);
      i = parent;
    }
  }

  pop(): number | undefined {
    if (this.ids.length === 0) return undefined;
    const top = this.ids[0];
    const lastId = this.ids.pop()!;
    const lastCost = this.costs.pop()!;
    if (this.ids.length > 0) {
      this.ids[0] = lastId;
      this.costs[0] = lastCost;
      let i = 0;
      while (true) {
        const left = i * 2 + 1;
        const right = left + 1;
        let smallest = i;
        if (left < this.ids.length && this.costs[left] < this.costs[smallest]) smallest = left;
        if (right < this.ids.length && this.costs[right] < this.costs[smallest]) smallest = right;
        if (smallest === i) break;
        this.swap(i, smallest);
        i = smallest;
      }
    }
    return top;
  }

  private swap(a: number, b: number): void {
    const id = this.ids[a];
    this.ids[a] = this.ids[b];
    this.ids[b] = id;
    const cost = this.costs[a];
    this.costs[a] = this.costs[b];
    this.costs[b] = cost;
  }
}
