import {
  FLOOR_TOP_Y,
  getTeamBase,
  MAP_WIDTH,
  type PhysicsInput,
  ROLE_CONFIG,
  type RoleKey,
  type TeamKey,
} from "@space-king/shared";
import { FlyerNavigator } from "./navigation/flyer.js";
import { canWorkerReachPoint, WorkerNavigator } from "./navigation/worker.js";
import type { BotTeamMemory } from "./teamMemory.js";
import type { BotPlayerView, BotResourceView, BotWorld } from "./types.js";

const IDLE_INPUT: PhysicsInput = {
  left: false,
  right: false,
  jump: false,
  attack: false,
};

// Resources snapped up from the body's center; a 16px stand-off keeps the
// flyer's full hitbox clear of the platform the resource sits on, while still
// staying inside RESOURCE_PICKUP_RADIUS (20px).
const FLYER_PICKUP_OFFSET = 16;

const KING_THREAT_RADIUS = 160;
const KING_PREFER_FLYER_ONLY = 160;

const SOLDIER_ALIGN_PX = 15;
// Start a dive from at most this far above the target's top edge. A dash
// travels 175px over its full duration.
const SOLDIER_ATTACK_TOP_MARGIN = 90;

function centerX(body: { x: number; width: number }): number {
  return body.x + body.width / 2;
}

function centerY(body: { y: number; height: number }): number {
  return body.y + body.height / 2;
}

export class BotBrain {
  private readonly flyer = new FlyerNavigator();
  private readonly worker = new WorkerNavigator();
  private claimedResourceId: string | null = null;
  private targetId: string | null = null;

  constructor(
    private readonly id: string,
    private readonly memory: BotTeamMemory,
  ) {}

  reset(): void {
    this.flyer.reset();
    this.worker.reset();
    this.releaseClaim();
    this.releaseTargetClaim();
    this.targetId = null;
  }

  think(world: BotWorld, dtMs: number): PhysicsInput {
    switch (world.role) {
      case "worker":
        return this.thinkWorker(world);
      case "king":
        return this.thinkKing(world, dtMs);
      case "soldier":
        return this.thinkSoldier(world, dtMs);
    }
  }

  private releaseClaim(): void {
    if (!this.claimedResourceId) return;
    this.memory.releaseResource(this.claimedResourceId, this.id);
    this.claimedResourceId = null;
  }

  private releaseTargetClaim(): void {
    if (!this.targetId) return;
    this.memory.releaseTarget(this.targetId, this.id);
  }

  private baseGoal(world: BotWorld): { x: number; y: number } {
    const base = getTeamBase(world.team);
    return {
      x: base.markerX,
      y: FLOOR_TOP_Y - world.body.height / 2,
    };
  }

  private resourceGoal(resource: BotResourceView): { x: number; y: number } {
    return { x: resource.x, y: resource.y };
  }

  private validClaim(world: BotWorld): BotResourceView | null {
    if (!this.claimedResourceId) return null;
    const resource = world.resources.find((candidate) => candidate.id === this.claimedResourceId);
    const owner = this.memory.resourceOwner(this.claimedResourceId);
    if (!resource?.active || resource.carriedBy || (owner && owner !== this.id)) {
      this.releaseClaim();
      return null;
    }
    return resource;
  }

  private claimResource(world: BotWorld, role: RoleKey): BotResourceView | null {
    const body = world.body;
    const cx = centerX(body);
    const cy = centerY(body);
    let best: BotResourceView | null = null;
    let bestScore = Number.POSITIVE_INFINITY;

    for (const resource of world.resources) {
      if (!resource.active || resource.carriedBy) continue;
      const owner = this.memory.resourceOwner(resource.id);
      if (owner && owner !== this.id) continue;

      const workerReachable = canWorkerReachPoint(resource.x, resource.y);
      if (role === "worker" && !workerReachable) continue;

      let score = Math.hypot(resource.x - cx, resource.y - cy);
      if (role === "king" && !workerReachable) score -= KING_PREFER_FLYER_ONLY;
      if (score < bestScore) {
        bestScore = score;
        best = resource;
      }
    }

    if (best && this.memory.claimResource(best.id, this.id)) {
      this.claimedResourceId = best.id;
      return best;
    }
    return null;
  }

  private thinkWorker(world: BotWorld): PhysicsInput {
    let goal: { x: number; y: number };
    if (world.selfCarrying) {
      this.releaseClaim();
      goal = this.baseGoal(world);
    } else {
      const resource = this.validClaim(world) ?? this.claimResource(world, "worker");
      goal = resource ? this.resourceGoal(resource) : this.baseGoal(world);
    }
    this.worker.setGoal(goal.x, goal.y);
    return this.worker.tick(world.body);
  }

  private thinkKing(world: BotWorld, dtMs: number): PhysicsInput {
    const body = world.body;
    if (world.selfCarrying) {
      this.releaseClaim();
      const goal = this.baseGoal(world);
      this.flyer.setGoal(goal.x, goal.y);
    } else {
      const resource = this.validClaim(world) ?? this.claimResource(world, "king");
      if (resource) {
        const goal = this.resourceGoal(resource);
        this.flyer.setGoal(goal.x, goal.y - FLYER_PICKUP_OFFSET);
      } else {
        const goal = this.baseGoal(world);
        this.flyer.setGoal(goal.x, goal.y);
      }
    }

    const input = this.flyer.tick(body, world.map, dtMs);
    const threat = this.nearestThreat(world);
    if (!threat) return input;

    return this.evade(body, threat.body, input);
  }

  private thinkSoldier(world: BotWorld, dtMs: number): PhysicsInput {
    const body = world.body;
    const target = this.selectTarget(world);
    if (!target) {
      this.releaseTargetClaim();
      this.targetId = null;
      const goal = this.baseGoal(world);
      this.flyer.setGoal(goal.x, goal.y);
      const input = this.flyer.tick(body, world.map, dtMs);
      input.attack = false;
      return input;
    }

    if (this.targetId !== target.id) {
      this.releaseTargetClaim();
      if (!this.memory.claimTarget(target.id, this.id)) {
        const goal = this.baseGoal(world);
        this.flyer.setGoal(goal.x, goal.y);
        const input = this.flyer.tick(body, world.map, dtMs);
        input.attack = false;
        return input;
      }
      this.targetId = target.id;
    }
    const targetBody = target.body;
    const tx = centerX(targetBody);
    const targetTop = targetBody.y;
    const targetBottom = targetBody.y + targetBody.height;
    const desiredY = Math.max(body.height / 2 + 1, targetTop + 10 - body.height / 2);
    const formationX = this.formationOffsetX(world);
    this.flyer.setGoal(tx + formationX, desiredY);
    const input = this.flyer.tick(body, world.map, dtMs);

    const cx = centerX(body);
    const feet = body.y + body.height;
    const dx = tx - cx;
    const aligned = Math.abs(dx) <= SOLDIER_ALIGN_PX;
    const verticalWindow =
      feet >= targetTop - SOLDIER_ATTACK_TOP_MARGIN && feet <= targetBottom + 4;

    if (body.dashTimer > 0) {
      input.left = dx < -2;
      input.right = dx > 2;
      input.jump = false;
      input.attack = false;
      return input;
    }

    if (aligned && verticalWindow && !body.onGround && body.attackCooldown <= 0) {
      input.left = dx < -1.5;
      input.right = dx > 1.5;
      input.jump = false;
      input.attack = true;
      return input;
    }

    input.attack = false;
    if (body.onGround && aligned && verticalWindow && body.attackCooldown <= 0) {
      // Hop off the ground so the next tick can start the downward dash.
      input.jump = true;
    }
    return input;
  }

  private nearestThreat(world: BotWorld): BotPlayerView | null {
    const self = world.body;
    const cx = centerX(self);
    const cy = centerY(self);
    let best: BotPlayerView | null = null;
    let bestDistance = KING_THREAT_RADIUS;

    for (const player of world.players) {
      if (player.id === world.selfId) continue;
      if (player.team === world.team) continue;
      const body = player.body;
      if (body.hp <= 0 || body.respawnTimer > 0) continue;
      if (!ROLE_CONFIG[player.role].canAttack) continue;
      const distance = Math.hypot(centerX(body) - cx, centerY(body) - cy);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = player;
      }
    }
    return best;
  }

  private evade(
    body: BotWorld["body"],
    threatBody: BotWorld["body"],
    navigatorInput: PhysicsInput,
  ): PhysicsInput {
    const cx = centerX(body);
    const cy = centerY(body);
    const awayX = cx - centerX(threatBody);
    const awayY = cy - centerY(threatBody);

    let dir = awayX < -3 ? -1 : awayX > 3 ? 1 : 0;
    if (dir === 0) {
      const toCenter = MAP_WIDTH / 2 - cx;
      dir = toCenter < 0 ? -1 : 1;
    }
    if (dir < 0 && body.x <= 1) dir = 1;
    if (dir > 0 && body.x + body.width >= MAP_WIDTH - 1) dir = -1;

    const input: PhysicsInput = {
      left: dir < 0,
      right: dir > 0,
      jump: navigatorInput.jump,
      attack: false,
    };
    if (awayY > 12) input.jump = false;
    else if (awayY < -12) input.jump = true;
    else input.jump = body.vy > 0;
    return input;
  }

  private formationOffsetX(world: BotWorld): number {
    if (world.role !== "soldier") return 0;
    const peers = world.players
      .filter((player) => player.team === world.team && player.role === "soldier" && player.isBot)
      .map((player) => player.id)
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    if (peers.length < 2) return 0;
    const index = peers.indexOf(world.selfId);
    if (index < 0) return 0;
    return (index % 2 === 0 ? -1 : 1) * (SOLDIER_ALIGN_PX / 2);
  }

  private selectTarget(world: BotWorld): BotPlayerView | null {
    const self = world.body;
    const cx = centerX(self);
    const cy = centerY(self);
    let best: BotPlayerView | null = null;
    let bestScore = Number.POSITIVE_INFINITY;

    for (const player of world.players) {
      if (player.id === world.selfId) continue;
      if (player.team === world.team) continue;
      const body = player.body;
      if (body.hp <= 0 || body.respawnTimer > 0) continue;
      const owner = this.memory.targetOwner(player.id);
      if (owner && owner !== this.id) continue;

      const distance = Math.hypot(centerX(body) - cx, centerY(body) - cy);
      let score = distance;
      if (player.role === "king") score -= 220;
      if (player.carrying) score -= 140;
      if (player.role === "worker") score -= 70;
      if (player.role === "soldier") score -= 30;
      if (player.id === this.targetId) score -= 25;

      if (score < bestScore) {
        bestScore = score;
        best = player;
      }
    }
    return best;
  }
}

export const BOT_IDLE_INPUT = IDLE_INPUT;

export type { TeamKey };
