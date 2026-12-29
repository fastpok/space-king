import type { GameRoomState } from "@space-king/shared";
import type Phaser from "phaser";
import { COLORS, Label, Panel } from "./index";
import { row } from "./menuBackdrop";

export function roster(scene: Phaser.Scene, team: "blue" | "gold", x: number) {
  const color = team === "blue" ? COLORS.secondary : COLORS.gold;
  new Panel(scene, x, 372, 336, 452);
  const title = new Label(scene, x, 190, "", "heading", color);
  const stats = new Label(scene, x, 230, "", "body", COLORS.muted);
  row(scene, x, 260, 288);
  const players = new Label(scene, x - 140, 286, "").setOrigin(0).setLineSpacing(18);
  const statuses = new Label(scene, x + 140, 286, "", "body", color)
    .setOrigin(1, 0)
    .setAlign("right")
    .setLineSpacing(18);
  return (state: GameRoomState, id: string) => {
    const names: string[] = [];
    const flags: string[] = [];
    state.players.forEach((p) => {
      if (p.team !== team) return;
      names.push(p.role.toUpperCase() + (p.id === id ? " (YOU)" : ""));
      flags.push(p.pending ? "JOINING" : p.ready ? "READY" : "...");
    });
    title.setText(`${team.toUpperCase()}  /  ${names.length}`);
    const kills = team === "blue" ? state.blueScore : state.goldScore;
    const crystals = team === "blue" ? state.blueResources : state.goldResources;
    stats.setText(`${kills} kills    ${crystals} crystals`);
    players.setText(names.length ? names : ["No players yet"]);
    statuses.setText(flags.join("\n"));
  };
}
