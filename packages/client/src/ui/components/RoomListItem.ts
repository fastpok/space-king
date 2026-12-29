import Phaser from "phaser";
import { isTouchDevice } from "../../input/device";
import { COLORS, PLATE } from "../theme";
import { Label } from "./Label";

export interface RoomInfo {
  roomId: string;
  clients: number;
  maxClients: number;
  metadata?: { phase: string; playerCount: number; humanCount?: number };
}

export class RoomListItem extends Phaser.GameObjects.Container {
  constructor(scene: Phaser.Scene, y: number, room: RoomInfo, join: () => void) {
    super(scene, 452, y);
    const phase = room.metadata?.phase ?? "lobby";
    const count = room.metadata?.playerCount ?? room.clients;
    // Humans may join a lobby that is "full" of bots: the server evicts one
    // bot to open a slot, so only a full house of humans is actually locked.
    const humans = room.metadata?.humanCount ?? room.clients;
    const full = humans >= room.maxClients;
    const open = phase !== "gameover" && !full;
    const height = isTouchDevice() ? 76 : 46;
    const bg = scene.add.rectangle(0, 0, 720, height, PLATE.button, 0.65);
    this.add([
      bg,
      new Label(scene, -340, 0, room.roomId.slice(0, 8)).setOrigin(0, 0.5),
      new Label(scene, -108, 0, phase.toUpperCase(), "body", COLORS.secondary).setOrigin(0, 0.5),
      new Label(scene, 116, 0, `${count} / ${room.maxClients}`),
      new Label(
        scene,
        332,
        0,
        open ? "JOIN >" : full ? "FULL" : "ENDED",
        "button",
        COLORS.gold,
      ).setOrigin(1, 0.5),
    ]);
    this.setSize(720, height);
    if (open) {
      this.setInteractive({ useHandCursor: true });
      this.on("pointerover", () => bg.setFillStyle(PLATE.crimson, 1));
      this.on("pointerout", () => bg.setFillStyle(PLATE.button, 0.65));
      this.on("pointerup", join);
    } else {
      this.setAlpha(0.6);
    }
    scene.add.existing(this);
  }
}
