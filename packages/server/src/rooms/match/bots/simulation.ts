import {
  decodeRole,
  FLOOR_TOP_Y,
  getTeamBase,
  type RoleKey,
  type TeamKey,
} from "@space-king/shared";
import {
  type BotTeamSelection,
  MatchEngine,
  type NextInput,
  SIMULATION_CONTROLLER,
} from "../MatchEngine.js";

const FRAME_MS = 1000 / 60;
const NO_INPUT: NextInput = () => null;
const STUCK_THRESHOLD_TICKS = 60 * 3;
const MOVE_EPSILON = 0.15;
const LOCKSTEP_EPSILON = 0.01;

export interface BotSimulationConfig {
  name: string;
  host?: { team: TeamKey; role: RoleKey };
  fill?: BotTeamSelection[];
  maxSeconds?: number;
  group?: string;
}

export interface SimulationPlayerStats {
  id: string;
  team: TeamKey;
  role: RoleKey;
  isBot: boolean;
  distanceMoved: number;
  deaths: number;
  respawns: number;
  deliveries: number;
  maxStationarySeconds: number;
  stuckEpisodes: number;
}

export interface MatchSimulationResult {
  name: string;
  group?: string;
  host?: { team: TeamKey; role: RoleKey };
  fill: BotTeamSelection[];
  phase: string;
  winner: string;
  winCondition: string;
  durationTicks: number;
  durationSeconds: number;
  wallMs: number;
  timeout: boolean;
  blueScore: number;
  goldScore: number;
  blueResources: number;
  goldResources: number;
  deaths: number;
  kingDeaths: Record<TeamKey, number>;
  respawns: number;
  deliveries: Record<TeamKey, number>;
  deliveriesByRole: Record<RoleKey, number>;
  stuckBots: string[];
  maxLockstepTicks: number;
  maxLockstepPair: [string, string] | null;
  players: SimulationPlayerStats[];
}

interface TrackedPlayer {
  id: string;
  team: TeamKey;
  role: RoleKey;
  isBot: boolean;
  distanceMoved: number;
  deaths: number;
  respawns: number;
  deliveries: number;
  lastX: number;
  lastY: number;
  alive: boolean;
  stationaryTicks: number;
  episodeFlagged: boolean;
  maxStationaryTicks: number;
  stuckEpisodes: number;
}

export function runBotMatch(config: BotSimulationConfig): MatchSimulationResult {
  const startedAt = performance.now();
  const engine = new MatchEngine(undefined, { simulation: true });
  if (config.host) {
    engine.addPlayer("host");
    engine.command("host", { type: "selectTeam", team: config.host.team });
    engine.command("host", { type: "selectRole", role: config.host.role });
  }

  const fill = config.fill ?? ["all"];
  for (const team of fill) {
    engine.command(SIMULATION_CONTROLLER, { type: "fillBots", team });
  }
  engine.command(SIMULATION_CONTROLLER, { type: "startGame" });

  let countdownGuard = 0;
  while (engine.state.phase === "countdown" && countdownGuard < 600) {
    engine.step(FRAME_MS, NO_INPUT);
    countdownGuard++;
  }

  const tracked = new Map<string, TrackedPlayer>();
  engine.state.players.forEach((player, id) => {
    tracked.set(id, {
      id,
      team: player.team === "gold" ? "gold" : "blue",
      role: decodeRole(player.role),
      isBot: player.isBot,
      distanceMoved: 0,
      deaths: 0,
      respawns: 0,
      deliveries: 0,
      lastX: player.x,
      lastY: player.y,
      alive: player.alive,
      stationaryTicks: 0,
      episodeFlagged: false,
      maxStationaryTicks: 0,
      stuckEpisodes: 0,
    });
  });

  const lockstepTicks = new Map<string, number>();
  let maxLockstepTicks = 0;
  let maxLockstepPair: [string, string] | null = null;
  const kingDeaths: Record<TeamKey, number> = { blue: 0, gold: 0 };
  const deliveries: Record<TeamKey, number> = { blue: 0, gold: 0 };
  const deliveriesByRole: Record<RoleKey, number> = { king: 0, soldier: 0, worker: 0 };
  let deaths = 0;
  let respawns = 0;

  const maxTicks = Math.round((config.maxSeconds ?? 300) * 60);
  let ticks = 0;
  while (engine.state.phase === "playing" && ticks < maxTicks) {
    const resourcesBefore = new Map<string, { active: boolean; carriedBy: string }>();
    engine.state.resources.forEach((resource, id) => {
      resourcesBefore.set(id, { active: resource.active, carriedBy: resource.carriedBy });
    });

    engine.step(FRAME_MS, NO_INPUT);
    ticks++;

    engine.state.resources.forEach((resource, id) => {
      const before = resourcesBefore.get(id);
      if (!before?.active || resource.active || !before.carriedBy) return;
      const carrier = tracked.get(before.carriedBy);
      if (!carrier) return;
      carrier.deliveries++;
      deliveries[carrier.team]++;
      deliveriesByRole[carrier.role]++;
    });

    engine.state.players.forEach((player, id) => {
      const entry = tracked.get(id);
      if (!entry) return;

      if (entry.alive && (!player.alive || player.hp <= 0)) {
        entry.deaths++;
        deaths++;
        if (entry.role === "king") kingDeaths[entry.team]++;
        entry.stationaryTicks = 0;
        entry.episodeFlagged = false;
      } else if (!entry.alive && player.alive) {
        entry.respawns++;
        respawns++;
      }
      entry.alive = player.alive;

      if (!player.alive || player.hp <= 0) return;

      const moved = Math.hypot(player.x - entry.lastX, player.y - entry.lastY);
      entry.lastX = player.x;
      entry.lastY = player.y;
      entry.distanceMoved += moved;

      if (moved < MOVE_EPSILON) {
        entry.stationaryTicks++;
        entry.maxStationaryTicks = Math.max(entry.maxStationaryTicks, entry.stationaryTicks);
        if (
          entry.stationaryTicks >= STUCK_THRESHOLD_TICKS &&
          !entry.episodeFlagged &&
          !isSafeBaseIdle(
            player.team,
            player.x,
            player.y,
            player.width,
            player.height,
            player.carrying,
          )
        ) {
          entry.episodeFlagged = true;
          entry.stuckEpisodes++;
        }
      } else {
        entry.stationaryTicks = 0;
        entry.episodeFlagged = false;
      }
    });

    const bots: Array<{ id: string; team: string; x: number; y: number; vx: number; vy: number }> =
      [];
    engine.state.players.forEach((player, id) => {
      if (!player.isBot || !player.alive) return;
      bots.push({ id, team: player.team, x: player.x, y: player.y, vx: player.vx, vy: player.vy });
    });
    const activePairs = new Set<string>();
    for (let i = 0; i < bots.length; i++) {
      for (let j = i + 1; j < bots.length; j++) {
        const a = bots[i];
        const b = bots[j];
        if (a.team !== b.team) continue;
        if (
          Math.abs(a.x - b.x) > LOCKSTEP_EPSILON ||
          Math.abs(a.y - b.y) > LOCKSTEP_EPSILON ||
          Math.abs(a.vx - b.vx) > LOCKSTEP_EPSILON ||
          Math.abs(a.vy - b.vy) > LOCKSTEP_EPSILON
        ) {
          continue;
        }
        const key = a.id < b.id ? `${a.id}|${b.id}` : `${b.id}|${a.id}`;
        activePairs.add(key);
        const count = (lockstepTicks.get(key) ?? 0) + 1;
        lockstepTicks.set(key, count);
        if (count > maxLockstepTicks) {
          maxLockstepTicks = count;
          maxLockstepPair = a.id < b.id ? [a.id, b.id] : [b.id, a.id];
        }
      }
    }
    for (const key of lockstepTicks.keys()) {
      if (!activePairs.has(key)) lockstepTicks.set(key, 0);
    }
  }

  const players = [...tracked.values()].map((entry) => ({
    id: entry.id,
    team: entry.team,
    role: entry.role,
    isBot: entry.isBot,
    distanceMoved: Number(entry.distanceMoved.toFixed(1)),
    deaths: entry.deaths,
    respawns: entry.respawns,
    deliveries: entry.deliveries,
    maxStationarySeconds: Number((entry.maxStationaryTicks / 60).toFixed(2)),
    stuckEpisodes: entry.stuckEpisodes,
  }));
  const stuckBots = players
    .filter((player) => player.isBot && player.stuckEpisodes > 0)
    .map((player) => player.id);

  return {
    name: config.name,
    group: config.group,
    host: config.host,
    fill,
    phase: engine.state.phase,
    winner: engine.state.winner,
    winCondition: engine.state.winCondition,
    durationTicks: ticks,
    durationSeconds: Number((ticks / 60).toFixed(2)),
    wallMs: Math.round((performance.now() - startedAt) * 10) / 10,
    timeout: engine.state.phase === "playing",
    blueScore: engine.state.blueScore,
    goldScore: engine.state.goldScore,
    blueResources: engine.state.blueResources,
    goldResources: engine.state.goldResources,
    deaths,
    kingDeaths,
    respawns,
    deliveries,
    deliveriesByRole,
    stuckBots,
    maxLockstepTicks,
    maxLockstepPair,
    players,
  };
}

function isSafeBaseIdle(
  team: string,
  x: number,
  y: number,
  width: number,
  height: number,
  carrying: boolean,
): boolean {
  if (carrying) return false;
  const base = getTeamBase(team);
  const cx = x + width / 2;
  const feet = y + height;
  return Math.abs(cx - base.markerX) <= 120 && feet >= FLOOR_TOP_Y - 2;
}

export interface OrderComparison {
  group: string;
  first: string;
  second: string;
  matches: boolean;
  differences: string[];
}

export function compareOrderedResults(results: MatchSimulationResult[]): OrderComparison[] {
  const groups = new Map<string, MatchSimulationResult[]>();
  for (const result of results) {
    if (!result.group) continue;
    const list = groups.get(result.group) ?? [];
    list.push(result);
    groups.set(result.group, list);
  }

  const comparisons: OrderComparison[] = [];
  for (const [group, list] of groups) {
    if (list.length < 2) continue;
    const first = list[0];
    const second = list[1];
    const fields = [
      "winner",
      "winCondition",
      "durationTicks",
      "blueScore",
      "goldScore",
      "blueResources",
      "goldResources",
      "deaths",
      "respawns",
    ] as const;
    const differences: string[] = [];
    for (const field of fields) {
      if (first[field] !== second[field]) {
        differences.push(`${field}: ${first[field]} != ${second[field]}`);
      }
    }
    comparisons.push({
      group,
      first: first.name,
      second: second.name,
      matches: differences.length === 0,
      differences,
    });
  }
  return comparisons;
}
