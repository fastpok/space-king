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
  @type("boolean") attackMoving = false;
}

export class GameRoomState extends Schema {
  // @ts-ignore Type instantiation is excessively deep
  @type({ map: PlayerSchema }) players = new MapSchema<PlayerSchema>();
  @type("number") blueScore = 0;
  @type("number") goldScore = 0;
  @type("string") phase = "lobby";
  @type("number") countdown = 0;
  @type("string") winner = "";
}
