import { type GameRoomState, TEAM_FILL_TARGET } from "@space-king/shared";
import type Phaser from "phaser";
import { isTouchDevice } from "../input/device";
import { Button, COLORS, Label, Panel } from "./index";
import { row } from "./menuBackdrop";

// Shared horizontal grid inside each 336px panel: 288px of content, matching
// the divider line, with even gaps between the two- and three-column rows.
const CONTENT_WIDTH = 288;
const COLUMN_GAP = 8;
const TWO_COL_WIDTH = (CONTENT_WIDTH - COLUMN_GAP) / 2;
const THREE_COL_WIDTH = 90;
const THREE_COL_STEP = THREE_COL_WIDTH + (CONTENT_WIDTH - THREE_COL_WIDTH * 3) / 2;

const DESKTOP = {
  height: 40,
  titleY: 190,
  statsY: 230,
  dividerY: 260,
  rowStart: 288,
  rowStep: 34,
  removeHeight: 28,
  addY: 440,
  roleY: 488,
  utilityY: 536,
};
// On touch screens the side controls line up with the role, bot and action
// rows of the center picker (368 / 438 / 510) and the roster compresses above.
const TOUCH = {
  height: 52,
  titleY: 186,
  statsY: 218,
  dividerY: 240,
  rowStart: 254,
  rowStep: 24,
  removeHeight: 22,
  addY: 368,
  roleY: 438,
  utilityY: 510,
};

export type LobbyBotCommand = "addBot" | "fillBots" | "removeBot" | "clearBots";

export function roster(
  scene: Phaser.Scene,
  team: "blue" | "gold",
  x: number,
  send: (type: LobbyBotCommand, payload: Record<string, unknown>) => void,
) {
  const color = team === "blue" ? COLORS.secondary : COLORS.gold;
  const touch = isTouchDevice();
  const layout = touch ? TOUCH : DESKTOP;
  new Panel(scene, x, 372, 336, 452);
  const title = new Label(scene, x, layout.titleY, "", "heading", color);
  const stats = new Label(scene, x, layout.statsY, "", "body", COLORS.muted);
  row(scene, x, layout.dividerY, 288);

  const rows = Array.from({ length: TEAM_FILL_TARGET }, (_, i) => {
    const y = layout.rowStart + i * layout.rowStep;
    const name = new Label(scene, x - 140, y, "", "body").setOrigin(0, 0.5);
    const status = new Label(scene, x + 140, y, "", "body", color).setOrigin(1, 0.5);
    const state = { botId: "" };
    const remove = new Button(scene, x + 122, y, "X", {
      width: 36,
      height: layout.removeHeight,
      variant: "danger",
      onClick: () => {
        if (state.botId) send("removeBot", { botId: state.botId });
      },
    }).setVisible(false);
    return { name, status, remove, state };
  });

  // Per-team bot controls share the same height, width grid and spacing as the
  // center picker. Every command is lobby-only and server-validated.
  const buttonSize = { height: layout.height };
  const add = new Button(scene, x, layout.addY, "ADD BOT", {
    width: CONTENT_WIDTH,
    ...buttonSize,
    variant: "secondary",
    onClick: () => send("addBot", { team }),
  });
  const roleButtons = (["king", "worker", "soldier"] as const).map(
    (role, i) =>
      new Button(scene, x + (i - 1) * THREE_COL_STEP, layout.roleY, role.toUpperCase(), {
        width: THREE_COL_WIDTH,
        ...buttonSize,
        variant: "secondary",
        onClick: () => send("addBot", { team, role }),
      }),
  );
  const fill = new Button(
    scene,
    x - (TWO_COL_WIDTH + COLUMN_GAP) / 2,
    layout.utilityY,
    "FILL TEAM",
    {
      width: TWO_COL_WIDTH,
      ...buttonSize,
      variant: "secondary",
      onClick: () => send("fillBots", { team }),
    },
  );
  const clear = new Button(
    scene,
    x + (TWO_COL_WIDTH + COLUMN_GAP) / 2,
    layout.utilityY,
    "CLEAR BOTS",
    {
      width: TWO_COL_WIDTH,
      ...buttonSize,
      variant: "danger",
      onClick: () => send("clearBots", { team }),
    },
  );
  const botControls = [add, ...roleButtons, fill, clear];

  return (state: GameRoomState, id: string) => {
    const entries: Array<{
      id: string;
      role: string;
      isBot: boolean;
      pending: boolean;
      ready: boolean;
    }> = [];
    state.players.forEach((p, playerId) => {
      if (p.team !== team) return;
      entries.push({
        id: playerId,
        role: p.role,
        isBot: p.isBot,
        pending: p.pending,
        ready: p.ready,
      });
    });

    const me = state.players.get(id);
    const canManage = state.phase === "lobby" && !!me && !me.isBot && !me.pending;
    for (const button of botControls) button.setVisible(canManage);

    rows.forEach((rowEntry, i) => {
      const entry = entries[i];
      if (!entry) {
        rowEntry.name.setText("");
        rowEntry.status.setText("");
        rowEntry.remove.setVisible(false);
        rowEntry.state.botId = "";
        return;
      }
      const isMe = entry.id === id;
      const label = entry.role.toUpperCase();
      rowEntry.name.setText(entry.isBot ? `${label} (BOT)` : isMe ? `${label} (YOU)` : label);
      rowEntry.status.setText(
        entry.isBot ? "" : entry.pending ? "JOINING" : entry.ready ? "READY" : "...",
      );
      rowEntry.state.botId = entry.isBot ? entry.id : "";
      rowEntry.remove.setVisible(canManage && entry.isBot);
    });

    title.setText(`${team.toUpperCase()}  /  ${entries.length}`);
    const kills = team === "blue" ? state.blueScore : state.goldScore;
    const crystals = team === "blue" ? state.blueResources : state.goldResources;
    stats.setText(`${kills} kills    ${crystals} crystals`);
    if (entries.length === 0) rows[0].name.setText("No players yet");
  };
}
