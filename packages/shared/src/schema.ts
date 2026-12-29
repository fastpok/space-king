import { MapSchema, Schema, type } from "@colyseus/schema";
import { ROLE_CONFIG } from "./roles.js";

export class PlayerSchema extends Schema {
  @type("string") id = "";
  @type("string") team = "";
  @type("string") role = "soldier";
  @type("number") x = 0;
  @type("number") y = 0;
  @type("number") hp: number = ROLE_CONFIG.soldier.hp;
  @type("number") maxHp: number = ROLE_CONFIG.soldier.hp;
  @type("boolean") alive = true;
  @type("boolean") ready = false;
  @type("number") vy = 0;
  @type("number") vx = 0;
  @type("boolean") onGround = false;
  @type("number") width = 0;
  @type("number") height = 0;
  @type("number") damage = 0;
  @type("number") moveSpeed = 0;
  @type("number") attackCooldown = 0;
  @type("number") dashTimer = 0;
  @type("boolean") thrusting = false;
  @type("boolean") facingRight = true;
  @type("number") respawnTimer = 0;
  @type("number") spawnX = 0;
  @type("number") spawnY = 0;
  @type("number") hitSeq = 0;
  @type("number") attackSeq = 0;
  @type("boolean") carrying = false;
  @type("boolean") isBot = false;
  // True for a player who joined a room already past the lobby phase and
  // hasn't confirmed entry yet (see GameRoom's "confirmJoin" message). They
  // have no body/session -- excluded from physics/combat -- and may still
  // freely change team/role despite the room phase, until they confirm.
  @type("boolean") pending = false;
}

// Client-to-server input packet for Colyseus 0.18 native prediction. Must stay
// a flat schema: primitives only, no nested schemas or collections.
export class MoveInput extends Schema {
  @type("boolean") left = false;
  @type("boolean") right = false;
  @type("boolean") jump = false;
  @type("boolean") attack = false;
}

export class ResourceSchema extends Schema {
  @type("string") id = "";
  @type("number") x = 0;
  @type("number") y = 0;
  @type("boolean") active = true;
  @type("string") carriedBy = "";
}

export class GameRoomState extends Schema {
  @type({ map: PlayerSchema }) players = new MapSchema<PlayerSchema>();
  @type({ map: ResourceSchema }) resources = new MapSchema<ResourceSchema>();
  @type("number") blueScore = 0;
  @type("number") goldScore = 0;
  @type("number") blueResources = 0;
  @type("number") goldResources = 0;
  @type("string") phase = "lobby";
  @type("number") countdown = 0;
  @type("string") winner = "";
  @type("string") winCondition = "";
}
