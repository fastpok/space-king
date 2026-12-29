import {
  createBody,
  DOCKS,
  FLOOR_TOP_Y,
  LEVEL_MAP_DATA,
  MAP_HEIGHT,
  MAP_WIDTH,
  ROLE_CONFIG,
  stepBody,
  TICK_RATE,
  TILE_SIZE,
} from "@space-king/shared";

export interface WorkerPlatform {
  id: string;
  x1: number;
  x2: number;
  /** Top surface (feet) y coordinate. */
  y: number;
}

export interface WorkerEdge {
  from: string;
  to: string;
  takeoffX: number;
  dir: -1 | 1;
  jump: boolean;
  ticks: number;
}

export interface WorkerGraph {
  platforms: WorkerPlatform[];
  byId: Map<string, WorkerPlatform>;
  edges: Map<string, WorkerEdge[]>;
}

const WORKER_W = ROLE_CONFIG.worker.hitboxW;
const WORKER_H = ROLE_CONFIG.worker.hitboxH;
const MAX_EDGE_TICKS = 240;
const CANDIDATE_STEP = 8;

let graphCache: WorkerGraph | undefined;

export function getWorkerGraph(): WorkerGraph {
  if (!graphCache) graphCache = buildWorkerGraph();
  return graphCache;
}

export function workerPlatforms(): WorkerPlatform[] {
  return [
    { id: "floor", x1: 0, x2: MAP_WIDTH, y: FLOOR_TOP_Y },
    ...DOCKS.blue.map((rect, i) => ({
      id: `blue-dock-${i}`,
      x1: rect.col * TILE_SIZE,
      x2: (rect.col + rect.w) * TILE_SIZE,
      y: rect.row * TILE_SIZE,
    })),
    ...DOCKS.gold.map((rect, i) => ({
      id: `gold-dock-${i}`,
      x1: rect.col * TILE_SIZE,
      x2: (rect.col + rect.w) * TILE_SIZE,
      y: rect.row * TILE_SIZE,
    })),
  ];
}

export function platformUnder(body: {
  x: number;
  y: number;
  width: number;
  height: number;
  onGround: boolean;
}): WorkerPlatform | undefined {
  if (!body.onGround) return undefined;
  return findPlatformUnder(body, getWorkerGraph().platforms);
}

// Match resolveGround's any-overlap rule: the body is supported when its AABB
// overlaps a platform edge, not only when its center is over the platform.
function findPlatformUnder(
  body: { x: number; y: number; width: number; height: number },
  platforms: WorkerPlatform[],
): WorkerPlatform | undefined {
  const feet = body.y + body.height;
  let best: WorkerPlatform | undefined;
  for (const platform of platforms) {
    if (Math.abs(feet - platform.y) > 0.75) continue;
    if (body.x >= platform.x2 || body.x + body.width <= platform.x1) continue;
    if (!best || platform.x2 - platform.x1 < best.x2 - best.x1) best = platform;
  }
  return best;
}

function buildWorkerGraph(): WorkerGraph {
  const platforms = workerPlatforms();
  const byId = new Map(platforms.map((platform) => [platform.id, platform]));
  const edges = new Map<string, WorkerEdge[]>();
  for (const platform of platforms) edges.set(platform.id, []);

  // The map is mirror-symmetric but tile collision uses half-open pixel bounds,
  // so independently searching blue and gold platforms can pick launches a few
  // pixels apart. Solve only the canonical floor + blue docks, then mirror those
  // edges onto gold platforms.
  const canonicalSources = platforms.filter(
    (platform) => platform.id === "floor" || platform.id.startsWith("blue-"),
  );
  for (const from of canonicalSources) {
    for (const to of platforms) {
      if (from.id === to.id) continue;
      if (from.id === "floor" && to.id.startsWith("gold-")) continue;
      const edge = findBestEdge(from, to, platforms);
      if (edge) edges.get(from.id)!.push(edge);
    }
  }
  for (const from of canonicalSources) {
    for (const edge of [...(edges.get(from.id) ?? [])]) {
      const mirrored = mirrorEdge(edge);
      if (mirrored.from === mirrored.to) continue;
      edges.get(mirrored.from)!.push(mirrored);
    }
  }
  return { platforms, byId, edges };
}

function mirrorPlatformId(id: string): string {
  if (id.startsWith("blue-dock-")) return id.replace("blue-dock-", "gold-dock-");
  if (id.startsWith("gold-dock-")) return id.replace("gold-dock-", "blue-dock-");
  return id;
}

function mirrorEdge(edge: WorkerEdge): WorkerEdge {
  return {
    from: mirrorPlatformId(edge.from),
    to: mirrorPlatformId(edge.to),
    takeoffX: MAP_WIDTH - WORKER_W - edge.takeoffX,
    dir: edge.dir === 1 ? -1 : 1,
    jump: edge.jump,
    ticks: edge.ticks,
  };
}

function findBestEdge(
  from: WorkerPlatform,
  to: WorkerPlatform,
  platforms: WorkerPlatform[],
): WorkerEdge | null {
  const xMin = from.x1;
  const xMax = from.x2 - WORKER_W;
  if (xMax < xMin) return null;

  const horizontalGap = to.x2 < from.x1 ? from.x1 - to.x2 : to.x1 > from.x2 ? to.x1 - from.x2 : 0;
  if (horizontalGap > 260) return null;

  const rising = to.y < from.y;
  if (rising && from.y - to.y > 145) return null;

  // Candidate launch points are restricted to the part of the source platform
  // from which the target is within one horizontal jump/drop.
  const reach = rising ? 180 : 240;
  const centerMin = Math.max(xMin + WORKER_W / 2, to.x1 - reach);
  const centerMax = Math.min(xMax + WORKER_W / 2, to.x2 + reach);
  if (centerMin > centerMax) return null;

  let best: { edge: WorkerEdge; margin: number } | null = null;
  const fromCenter = (from.x1 + from.x2) / 2;
  for (const x of candidateTakeoffXs(centerMin - WORKER_W / 2, centerMax - WORKER_W / 2)) {
    for (const dir of [-1, 1] as const) {
      for (const jump of [true, false] as const) {
        if (!jump && rising) continue;
        if (!jump && dir === 1 && x < xMax - 0.001) {
          // Walking off the right edge is only useful from near that edge;
          // start the sweep close to it to keep graph construction fast.
          if (x + WORKER_W < from.x2 - CANDIDATE_STEP) continue;
        }
        if (!jump && dir === -1 && x > xMin + 0.001) {
          if (x > from.x1 + CANDIDATE_STEP) continue;
        }
        const sim = simulateHop(from, to, platforms, x, dir, jump);
        if (!sim) continue;
        const marginDelta = best ? sim.margin - best.margin : Number.POSITIVE_INFINITY;
        const currentCenterDist = Math.abs(x + WORKER_W / 2 - fromCenter);
        const bestCenterDist = best
          ? Math.abs(best.edge.takeoffX + WORKER_W / 2 - fromCenter)
          : Number.POSITIVE_INFINITY;
        if (
          !best ||
          marginDelta > 0.0001 ||
          (Math.abs(marginDelta) <= 0.0001 && currentCenterDist < bestCenterDist - 0.0001)
        ) {
          best = {
            margin: sim.margin,
            edge: {
              from: from.id,
              to: to.id,
              takeoffX: x,
              dir,
              jump,
              ticks: sim.ticks,
            },
          };
        }
      }
    }
  }
  return best?.edge ?? null;
}

// Sweep from the platform center in both directions, plus both exact edge
// positions. Anchoring the grid to the center keeps the candidate set exactly
// mirror-symmetric between blue and gold platforms of equal width.
function candidateTakeoffXs(xMin: number, xMax: number): number[] {
  const xs = [xMin, xMax];
  const center = (xMin + xMax) / 2;
  xs.push(center);
  for (let offset = CANDIDATE_STEP; ; offset += CANDIDATE_STEP) {
    let added = false;
    if (center - offset > xMin) {
      xs.push(center - offset);
      added = true;
    }
    if (center + offset < xMax) {
      xs.push(center + offset);
      added = true;
    }
    if (!added) break;
  }
  return xs.sort((a, b) => a - b);
}

function simulateHop(
  from: WorkerPlatform,
  to: WorkerPlatform,
  platforms: WorkerPlatform[],
  startX: number,
  dir: -1 | 1,
  jump: boolean,
): { ticks: number; margin: number } | null {
  const body = createBody("worker-probe", startX, from.y - WORKER_H, "worker");
  body.onGround = true;
  body.vx = 0;
  body.vy = 0;

  let airborne = false;
  for (let tick = 0; tick < MAX_EDGE_TICKS; tick++) {
    stepBody(
      body,
      LEVEL_MAP_DATA,
      {
        left: dir === -1,
        right: dir === 1,
        jump: jump && tick === 0,
        attack: false,
      },
      TICK_RATE,
    );
    if (body.y > MAP_HEIGHT + 200 || body.x < -50 || body.x > MAP_WIDTH + 50) return null;

    if (!body.onGround) airborne = true;
    if (!body.onGround) continue;

    const landed = findPlatformUnder(body, platforms);
    if (!airborne) {
      // Still walking along the source platform (only possible for a
      // no-jump edge before reaching its edge).
      if (jump) return null;
      continue;
    }
    if (!landed || landed.id !== to.id) return null;
    if (body.x < to.x1 || body.x + body.width > to.x2) return null;
    const margin = Math.min(body.x - to.x1, to.x2 - (body.x + body.width));
    return { ticks: tick + 1, margin };
  }
  return null;
}
