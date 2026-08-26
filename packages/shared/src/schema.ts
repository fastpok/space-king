import { Schema, MapSchema, type } from "@colyseus/schema";

export class PlayerSchema extends Schema {
  @type("string") id = "";
  @type("string") team = "";
  @type("string") role = "soldier";
  @type("number") x = 0;
  @type("number") y = 0;
  @type("number") hp = 3;
  @type("number") maxHp = 3;
  @type("boolean") alive = true;
  @type("boolean") ready = false;
  @type("number") vy = 0;
  @type("number") lastProcessedInputSeq = 0;
  @type("number") hitSeq = 0;
  @type("number") attackSeq = 0;
  @type("boolean") carrying = false;
  // True for a player who joined a room already past the lobby phase and
  // hasn't confirmed entry yet (see GameRoom's "confirmJoin" message). They
  // have no body/session -- excluded from physics/combat -- and may still
  // freely change team/role despite the room phase, until they confirm.
  @type("boolean") pending = false;
}

export class ResourceSchema extends Schema {
  @type("string") id = "";
  @type("number") x = 0;
  @type("number") y = 0;
  @type("boolean") active = true;
  @type("string") carriedBy = "";
}

export class GameRoomState extends Schema {
  // @ts-ignore Type instantiation is excessively deep
  @type({ map: PlayerSchema }) players = new MapSchema<PlayerSchema>();
  // @ts-ignore Type instantiation is excessively deep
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
