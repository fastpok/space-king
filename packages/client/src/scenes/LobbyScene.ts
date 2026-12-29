import type { Client, Room } from "@colyseus/sdk";
import { GameRoomState } from "@space-king/shared";
import Phaser from "phaser";
import { isTouchDevice } from "../input/device";
import { Button, COLORS, Label, Panel } from "../ui";
import { menuFrame } from "../ui/menuBackdrop";
import { RoomBrowser } from "../ui/RoomBrowser";
import { roster } from "../ui/Roster";

export class LobbyScene extends Phaser.Scene {
  private client?: Client;
  private room?: Room<GameRoomState>;
  private leaving = false;

  constructor() {
    super("LobbyScene");
  }

  init(data: { client?: Client; room?: Room<GameRoomState> }) {
    this.client = data.client;
    this.room = data.room;
    this.leaving = false;
  }

  create() {
    this.children.removeAll(true);
    const title = menuFrame(this, "FIND A ROOM", async () => {
      if (this.leaving) return;
      this.leaving = true;
      try {
        await this.room?.leave(true);
      } catch {
        /* room may already be gone */
      }
      if (this.scene.isActive("LobbyScene")) this.scene.start("MenuScene");
    });
    if (this.room) {
      this.showRoom(this.room, title, true);
      return;
    }
    const browser = new RoomBrowser(this, async (id) => {
      const room = id
        ? await this.client!.joinById(id, {}, GameRoomState)
        : await this.client!.create("game", {}, GameRoomState);
      if (!browser.active || this.leaving) {
        await room.leave(true);
        return;
      }
      browser.destroy();
      this.room = room;
      this.showRoom(room, title);
    });
  }

  private showRoom(room: Room<GameRoomState>, title: Label, returning = false) {
    title.setText(`ROOM  /  ${room.roomId.slice(0, 8)}`);
    const sendBot = (
      type: "addBot" | "fillBots" | "removeBot" | "clearBots",
      payload: Record<string, unknown>,
    ) => room.send(type, payload);
    const blue = roster(this, "blue", 232, sendBot);
    const gold = roster(this, "gold", 1048, sendBot);
    new Panel(this, 640, 372, 432, 452);
    const countdown = new Label(this, 640, 654, "", "heading");
    const intermission = new Label(this, 640, 372, "NEXT ROUND SOON", "body").setVisible(false);
    const enter = () => {
      if (this.leaving) return;
      room.onStateChange.remove(sync);
      this.scene.start("GameScene", { room });
    };

    // Only the first server snapshot distinguishes a late join from a new lobby.
    let updatePicker: (() => void) | undefined;
    let late = false;
    const sync = () => {
      if (this.leaving) return;
      const state = room.state;
      const me = state.players.get(room.sessionId);
      blue(state, room.sessionId);
      gold(state, room.sessionId);
      const waiting = returning && state.phase === "gameover";
      intermission.setVisible(waiting);
      if (waiting) return;
      returning = false;
      if (!updatePicker) {
        late = me?.pending ?? state.phase !== "lobby";
        updatePicker = this.picker(room, late, enter);
      }
      if (late && state.phase === "lobby" && me && !me.pending) {
        // Server turned an unconfirmed late joiner into a normal lobby player.
        this.scene.restart({ room });
        return;
      }
      if (!me?.pending && (state.phase === "playing" || state.phase === "gameover")) {
        enter();
        return;
      }
      updatePicker();
      countdown.setText(late && state.phase === "countdown" ? `LAUNCH IN  ${state.countdown}` : "");
    };
    room.onStateChange(sync);
    this.events.once("shutdown", () => room.onStateChange.remove(sync));
    if (room.state.players.has(room.sessionId)) sync();
  }

  private picker(room: Room<GameRoomState>, late: boolean, enter: () => void) {
    const controls = this.add.container();
    const touch = isTouchDevice();
    // One button height and one two-column grid for every action row in the
    // picker. The 376px content width matches the 184px pair / 120px trio.
    const buttonHeight = touch ? 52 : 40;
    const buttonSize = { height: buttonHeight };
    const twoCol = (column: 0 | 1) => 640 + (column === 0 ? -96 : 96);
    const teams = ["blue", "gold"].map(
      (team, i) =>
        new Button(this, twoCol(i as 0 | 1), touch ? 204 : 230, team.toUpperCase(), {
          width: 184,
          variant: "secondary",
          ...buttonSize,
          onClick: () => room.send("selectTeam", { team }),
        }),
    );
    const teamTitle = new Label(this, 640, touch ? 166 : 182, "TEAM", "button", COLORS.muted);
    const roleTitle = new Label(this, 640, touch ? 252 : 296, "ROLE", "button", COLORS.muted);
    const roles = ["king", "soldier", "worker"].map((role, i) => {
      const x = 640 + (i - 1) * 128;
      const select = () => room.send("selectRole", { role });
      const icon = this.add
        .image(x, touch ? 310 : 366, `${role}-blue-idle`)
        .setInteractive({ useHandCursor: true })
        .on("pointerup", select);
      const button = new Button(this, x, touch ? 368 : 440, role.toUpperCase(), {
        width: 120,
        variant: "secondary",
        ...buttonSize,
        onClick: select,
      });
      return { role, button, icon };
    });
    const lobbyBots = late
      ? []
      : [
          new Button(this, twoCol(0), touch ? 438 : 488, "FILL LOBBY", {
            width: 184,
            variant: "secondary",
            ...buttonSize,
            onClick: () => room.send("fillBots", { team: "all" }),
          }),
          new Button(this, twoCol(1), touch ? 438 : 488, "CLEAR BOTS", {
            width: 184,
            variant: "danger",
            ...buttonSize,
            onClick: () => room.send("clearBots", { team: "all" }),
          }),
        ];
    const actionY = touch ? 510 : 536;
    const ready = late
      ? undefined
      : new Button(this, twoCol(0), actionY, "READY", {
          width: 184,
          ...buttonSize,
          onClick: () => room.send("ready", { ready: true }),
        });
    const start = new Button(
      this,
      late ? 640 : twoCol(1),
      actionY,
      late ? "JOIN GAME" : "START GAME",
      {
        width: late ? 376 : 184,
        selected: true,
        ...buttonSize,
        onClick: () => {
          if (!late) return room.send("startGame", {});
          room.send("confirmJoin", {});
          enter();
        },
      },
    );
    controls.add([teamTitle, roleTitle, ...teams, ...lobbyBots, start]);
    if (ready) controls.add(ready);
    roles.forEach(({ button, icon }) => {
      controls.add([button, icon]);
    });
    const avatar = this.add.image(640, 316, "soldier-blue-idle").setScale(2);
    const timer = new Label(this, 640, 488, "", "title");
    const launch = this.add.container(0, 0, [avatar, timer]);
    return () => {
      const me = room.state.players.get(room.sessionId);
      const locked = !late && room.state.phase === "countdown";
      controls.setVisible(!locked);
      launch.setVisible(locked);
      if (locked) {
        avatar.setTexture(me ? `${me.role}-${me.team}-idle` : "soldier-blue-idle");
        timer.setText(`LAUNCH IN  ${room.state.countdown}`);
        return;
      }
      teams.forEach((button, i) => {
        button.setSelected(me?.team === (i ? "gold" : "blue"));
      });
      roles.forEach(({ role, button, icon }) => {
        const team = me?.team === "gold" ? "gold" : "blue";
        icon.setTexture(`${role}-${team}-idle`);
        button.setSelected(me?.role === role);
      });
      ready?.setLabel(me?.ready ? "READY!" : "READY").setEnabled(!me?.ready);
    };
  }
}
