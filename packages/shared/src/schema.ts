import { Schema, MapSchema, type } from "@colyseus/schema";

export class PlayerSchema extends Schema {
  @type("string") id = "";
  @type("string") team = "";
  @type("number") x = 0;
  @type("number") y = 0;
  @type("number") hp = 3;
  @type("boolean") alive = true;
}

export class GameRoomState extends Schema {
  // @ts-ignore Type instantiation is excessively deep
  @type({ map: PlayerSchema }) players = new MapSchema<PlayerSchema>();
  @type("number") blueScore = 0;
  @type("number") goldScore = 0;
}
