import {
  type EntityBody,
  type PhysicsInput,
  RESOURCE_PICKUP_RADIUS,
  ROLE_CONFIG,
} from "@space-king/shared";
import {
  getWorkerGraph,
  platformUnder,
  type WorkerEdge,
  type WorkerGraph,
  type WorkerPlatform,
} from "./workerGraph.js";

const WORKER_W = ROLE_CONFIG.worker.hitboxW;
const WORKER_H = ROLE_CONFIG.worker.hitboxH;
const IDLE_INPUT: PhysicsInput = {
  left: false,
  right: false,
  jump: false,
  attack: false,
};

export interface WorkerSpot {
  platformId: string;
  /** Desired body.x when standing at this spot. */
  standX: number;
  /** Distance from the standing body center to the requested point. */
  dist: number;
}

export const WORKER_PICKUP_TOLERANCE = RESOURCE_PICKUP_RADIUS - 2;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function workerSpotsForGoal(x: number, y: number, tolerance: number): WorkerSpot[] {
  const graph = getWorkerGraph();
  const reachable = reachableFromFloor(graph);
  const spots: WorkerSpot[] = [];
  for (const platform of graph.platforms) {
    if (!reachable.has(platform.id)) continue;
    const standX = clamp(x - WORKER_W / 2, platform.x1, platform.x2 - WORKER_W);
    const centerX = standX + WORKER_W / 2;
    const centerY = platform.y - WORKER_H / 2;
    const dist = Math.hypot(centerX - x, centerY - y);
    if (dist <= tolerance + 0.0001) {
      spots.push({ platformId: platform.id, standX, dist });
    }
  }
  return spots.sort((a, b) => a.dist - b.dist);
}

export function canWorkerReachPoint(
  x: number,
  y: number,
  tolerance = WORKER_PICKUP_TOLERANCE,
): boolean {
  return workerSpotsForGoal(x, y, tolerance).length > 0;
}

/**
 * Platform-graph navigator for Worker. The graph edges are precomputed by
 * simulating real Worker jumps/walk-offs through the shared physics, so the
 * guide here is exactly as capable as a human Worker -- no teleporting, no
 * flying.
 */
export class WorkerNavigator {
  private hasGoal = false;
  private goalX = 0;
  private goalY = 0;
  private tolerance = WORKER_PICKUP_TOLERANCE;

  private activeEdge: WorkerEdge | null = null;
  private edgeTick = 0;

  reset(): void {
    this.hasGoal = false;
    this.activeEdge = null;
    this.edgeTick = 0;
  }

  setGoal(x: number, y: number, tolerance = WORKER_PICKUP_TOLERANCE): void {
    this.hasGoal = true;
    this.goalX = x;
    this.goalY = y;
    this.tolerance = tolerance;
  }

  tick(body: EntityBody): PhysicsInput {
    if (!this.hasGoal) return { ...IDLE_INPUT };

    if (this.activeEdge) {
      const result = this.continueEdge(body);
      if (result) return result;
    }

    if (!body.onGround) {
      return horizontalTowardX(body, this.goalX - WORKER_W / 2);
    }

    const current = platformUnder(body);
    if (!current) return { ...IDLE_INPUT };

    const route = planRoute(current.id, this.goalX, this.goalY, this.tolerance);
    if (!route) return { ...IDLE_INPUT };

    if (route.path.length <= 1) {
      return horizontalTowardX(body, route.standX);
    }

    const nextId = route.path[1];
    const graph = getWorkerGraph();
    const edge = graph.edges.get(current.id)?.find((candidate) => candidate.to === nextId);
    if (!edge) return { ...IDLE_INPUT };

    if (Math.abs(edge.takeoffX - body.x) > 2) {
      return horizontalTowardX(body, edge.takeoffX);
    }

    this.activeEdge = edge;
    this.edgeTick = 1;
    return {
      left: edge.dir < 0,
      right: edge.dir > 0,
      jump: edge.jump,
      attack: false,
    };
  }

  private continueEdge(body: EntityBody): PhysicsInput | null {
    const edge = this.activeEdge!;
    if (body.onGround && this.edgeTick > 0) {
      const landed = platformUnder(body);
      if (landed?.id === edge.to) {
        this.activeEdge = null;
        this.edgeTick = 0;
        return null;
      }
      if (!edge.jump && landed?.id === edge.from) {
        // Still walking along the source platform before stepping off.
      } else {
        this.activeEdge = null;
        this.edgeTick = 0;
        return null;
      }
    } else if (this.edgeTick > edge.ticks + 90) {
      this.activeEdge = null;
      this.edgeTick = 0;
      return null;
    }

    const jump = edge.jump && this.edgeTick === 0;
    this.edgeTick++;
    return {
      left: edge.dir < 0,
      right: edge.dir > 0,
      jump,
      attack: false,
    };
  }
}

function horizontalTowardX(body: EntityBody, targetX: number): PhysicsInput {
  const dx = targetX - body.x;
  if (Math.abs(dx) <= 2) return { ...IDLE_INPUT };
  return {
    left: dx < 0,
    right: dx > 0,
    jump: false,
    attack: false,
  };
}

function planRoute(
  fromPlatformId: string,
  goalX: number,
  goalY: number,
  tolerance: number,
): { path: string[]; standX: number } | null {
  const graph = getWorkerGraph();
  const spots = workerSpotsForGoal(goalX, goalY, tolerance);
  if (spots.length === 0) return null;

  const spotByPlatform = new Map<string, WorkerSpot>();
  for (const spot of spots) spotByPlatform.set(spot.platformId, spot);

  const distances = new Map<string, number>();
  const previous = new Map<string, string>();
  const unvisited = new Set<string>();
  for (const platform of graph.platforms) {
    distances.set(platform.id, Number.POSITIVE_INFINITY);
    unvisited.add(platform.id);
  }
  distances.set(fromPlatformId, 0);

  while (unvisited.size > 0) {
    let current: string | null = null;
    let best = Number.POSITIVE_INFINITY;
    for (const id of unvisited) {
      const d = distances.get(id)!;
      if (d < best) {
        best = d;
        current = id;
      }
    }
    if (!current || best === Number.POSITIVE_INFINITY) break;
    unvisited.delete(current);

    const edges = graph.edges.get(current) ?? [];
    for (const edge of edges) {
      if (!unvisited.has(edge.to)) continue;
      const cost = best + 20 + edge.ticks;
      if (cost < (distances.get(edge.to) ?? Number.POSITIVE_INFINITY)) {
        distances.set(edge.to, cost);
        previous.set(edge.to, current);
      }
    }
  }

  let bestSpot: WorkerSpot | null = null;
  let bestCost = Number.POSITIVE_INFINITY;
  for (const spot of spots) {
    const cost = distances.get(spot.platformId) ?? Number.POSITIVE_INFINITY;
    if (cost < bestCost) {
      bestCost = cost;
      bestSpot = spot;
    }
  }
  if (!bestSpot || !Number.isFinite(bestCost)) return null;

  const path: string[] = [];
  let cursor: string | undefined = bestSpot.platformId;
  while (cursor) {
    path.unshift(cursor);
    if (cursor === fromPlatformId) break;
    cursor = previous.get(cursor);
  }
  if (path[0] !== fromPlatformId) return null;
  return { path, standX: bestSpot.standX };
}

const reachableCache = new WeakMap<WorkerGraph, Set<string>>();

function reachableFromFloor(graph: WorkerGraph): Set<string> {
  const cached = reachableCache.get(graph);
  if (cached) return cached;
  const seen = new Set<string>(["floor"]);
  const queue = ["floor"];
  while (queue.length > 0) {
    const id = queue.shift()!;
    for (const edge of graph.edges.get(id) ?? []) {
      if (seen.has(edge.to)) continue;
      seen.add(edge.to);
      queue.push(edge.to);
    }
  }
  reachableCache.set(graph, seen);
  return seen;
}

// Re-exported for tests/debugging without exposing graph internals everywhere.
export function debugWorkerGraph(): WorkerGraph {
  return getWorkerGraph();
}

export type { WorkerPlatform };
