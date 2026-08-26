import Phaser from "phaser";
import { Client, type Room } from "@colyseus/sdk";
import { type GameRoomState } from "@slayer-king/shared";
import { Button, Label, RoomListItem, COLORS, BUTTON_SIZE, SPACING } from "../ui";

interface RoomInfo {
  roomId: string;
  clients: number;
  maxClients: number;
  metadata?: { phase: string; playerCount: number };
}

export class LobbyScene extends Phaser.Scene {
  private client?: Client;
  private room?: Room<GameRoomState>;
  private roomListItems: RoomListItem[] = [];
  private statusText?: Label;
  private countdownText?: Label;
  private readyBtn?: Button;
  private startBtn?: Button;
  private refreshBtn?: Button;
  private createBtn?: Button;
  private soldierBtn?: Button;
  private kingBtn?: Button;
  private workerBtn?: Button;
  private onChangeCleanup?: () => void;

  constructor() {
    super("LobbyScene");
  }

  init(data: { client?: Client; room?: Room<GameRoomState> }) {
    this.client = data.client!;
    this.room = data.room;
  }

  create() {
    // Re-entering this scene (e.g. GameScene -> LobbyScene after a round)
    // previously leaked every Label/Button from the last run -- same class of
    // bug as GameScene's, see its create() for the full explanation.
    this.children.removeAll(true);

    this.roomListItems = [];
    this.readyBtn = undefined;
    this.startBtn = undefined;
    this.refreshBtn = undefined;
    this.createBtn = undefined;
    this.soldierBtn = undefined;
    this.kingBtn = undefined;
    this.workerBtn = undefined;
    this.onChangeCleanup = undefined;

    const cx = this.scale.width / 2;

    new Label(this, cx, 24, "LOBBY", "heading");

    this.statusText = new Label(this, cx, 58, "Loading rooms...", "body", COLORS.muted);

    this.countdownText = new Label(this, cx, 280, "", "title", COLORS.warning);
    this.countdownText.setVisible(false);

    new Button(this, cx, this.scale.height - 24, "BACK", {
      variant: "secondary",
      onClick: async () => {
        if (this.room) {
          await this.room.leave(true);
          this.room = undefined;
        }
        this.scene.start("MenuScene");
      },
    });

    this.events.once("shutdown", () => {
      if (this.onChangeCleanup) this.onChangeCleanup();
    });

    if (this.room) {
      this.onJoinedRoom(this.room);
      return;
    }

    this.refreshBtn = new Button(this, cx - BUTTON_SIZE.width / 2 - 8, 96, "REFRESH", {
      variant: "secondary",
      onClick: () => this.fetchRooms(),
    });

    this.createBtn = new Button(this, cx + BUTTON_SIZE.width / 2 + 8, 96, "CREATE ROOM", {
      variant: "primary",
      onClick: () => this.createRoom(),
    });

    this.fetchRooms();
  }

  private async createRoom() {
    this.createBtn?.setLabel("CREATING...");
    this.createBtn?.setEnabled(false);
    try {
      const { GameRoomState } = await import("@slayer-king/shared");
      const room = await this.client?.create("game", {}, GameRoomState);
      if (room) this.onJoinedRoom(room);
      else {
        this.createBtn?.setLabel("CREATE ROOM");
        this.createBtn?.setEnabled(true);
        this.createBtn?.setColor(COLORS.danger);
      }
    } catch {
      this.createBtn?.setLabel("CREATE ROOM");
      this.createBtn?.setEnabled(true);
      this.createBtn?.setColor(COLORS.danger);
    }
  }

  private async fetchRooms() {
    this.statusText?.setText("Loading rooms...");
    this.statusText?.setColor(COLORS.muted);

    this.clearRoomList();

    try {
      const res = await fetch("/rooms");
      const rooms: RoomInfo[] = await res.json();

      if (rooms.length === 0) {
        this.statusText?.setText("No rooms found. Create one!");
        return;
      }

      this.statusText?.setText(`${rooms.length} room(s) available:`);
      const cx = this.scale.width / 2;
      let y = 136;

      for (const r of rooms) {
        const phase = r.metadata?.phase ?? "lobby";
        const playerCount = r.metadata?.playerCount ?? r.clients;
        const full = playerCount >= r.maxClients;
        const joinable = phase !== "gameover" && !full;
        const inProgress = phase === "countdown" || phase === "playing";

        const label = `${joinable ? ">" : " "} [${playerCount}/${r.maxClients}] ${phase.toUpperCase()}  ID:${r.roomId.slice(0, 8)}`;

        const color = !joinable
          ? COLORS.dim
          : inProgress
            ? COLORS.warning
            : COLORS.secondary;

        const item = new RoomListItem(this, cx, y, label, {
          color,
          hoverColor: inProgress ? "#ffcc66" : COLORS.secondaryHover,
          onJoin: joinable ? () => this.joinRoom(r.roomId, label, color) : undefined,
        });
        item.setData("roomId", r.roomId);

        this.roomListItems.push(item);
        y += 22;
      }
    } catch {
      this.statusText?.setText("Failed to fetch rooms");
      this.statusText?.setColor(COLORS.danger);
    }
  }

  private async joinRoom(roomId: string, label: string, color: string) {
    const item = this.roomListItems.find((i) => i.getData("roomId") === roomId);
    item?.setText("[ JOINING... ]");
    item?.setColor(COLORS.muted);
    try {
      const { GameRoomState } = await import("@slayer-king/shared");
      const room = await this.client?.joinById(roomId, {}, GameRoomState);
      if (room) this.onJoinedRoom(room);
      else {
        item?.setText(label);
        item?.setColor(COLORS.danger);
      }
    } catch {
      item?.setText(label);
      item?.setColor(COLORS.danger);
    }
  }

  private onJoinedRoom(room: Room<GameRoomState>) {
    this.room = room;
    this.clearRoomList();
    this.refreshBtn?.destroy();
    this.createBtn?.destroy();
    if (room.state.phase === "lobby") {
      this.showRoleButtons();
      this.showReadyButton();
      this.showStartButton();
    }

    const stateHandler = () => {
      this.refreshInRoomUI();
    };
    room.onStateChange(stateHandler);
    this.onChangeCleanup = () => room.onStateChange.remove(stateHandler);

    this.refreshInRoomUI();
  }

  private clearRoomList() {
    for (const item of this.roomListItems) {
      if (item.active) item.destroy();
    }
    this.roomListItems = [];
    this.statusText?.setText("Joined room");
    this.statusText?.setColor(COLORS.muted);
  }

  private showRoleButtons() {
    this.soldierBtn?.destroy();
    this.kingBtn?.destroy();
    this.workerBtn?.destroy();
    const cx = this.scale.width / 2;
    const width = 100;
    const step = width + 8;

    this.soldierBtn = new Button(this, cx - step, 150, "SOLDIER", {
      width,
      variant: "secondary",
      onClick: () => this.room?.send("selectRole", { role: "soldier" }),
    });

    this.workerBtn = new Button(this, cx, 150, "WORKER", {
      width,
      variant: "secondary",
      onClick: () => this.room?.send("selectRole", { role: "worker" }),
    });

    this.kingBtn = new Button(this, cx + step, 150, "KING", {
      width,
      variant: "secondary",
      onClick: () => this.room?.send("selectRole", { role: "king" }),
    });
  }

  private showReadyButton() {
    this.readyBtn?.destroy();
    const cx = this.scale.width / 2;

    this.readyBtn = new Button(this, cx, 200, "READY", {
      variant: "primary",
      onClick: () => {
        this.room?.send("ready", { ready: true });
      },
    });
  }

  private showStartButton() {
    this.startBtn?.destroy();
    const cx = this.scale.width / 2;

    this.startBtn = new Button(this, cx, 200 + BUTTON_SIZE.height + SPACING.buttonGap, "START GAME", {
      variant: "danger",
      onClick: () => {
        this.room?.send("startGame", {});
      },
    });
  }

  private refreshInRoomUI() {
    if (!this.room) return;
    const state = this.room.state;

    if (state.phase === "playing") {
      if (this.onChangeCleanup) {
        this.onChangeCleanup();
        this.onChangeCleanup = undefined;
      }
      this.scene.start("GameScene", { room: this.room });
      return;
    }

    const playerList: string[] = [];
    state.players.forEach((p) => {
      const me = p.id === this.room!.sessionId ? " (you)" : "";
      const ready = p.ready ? "[READY]" : "[...]";
      playerList.push(`${p.team.toUpperCase()} ${p.role.toUpperCase()} ${ready}${me}`);
    });

    this.statusText?.setText(
      playerList.length > 0 ? `Players:\n  ${playerList.join("\n  ")}` : "Waiting for players..."
    );
    this.statusText?.setColor(COLORS.text);

    const me = state.players.get(this.room.sessionId);

    if (this.soldierBtn && this.kingBtn && this.workerBtn) {
      this.soldierBtn.setColor(me?.role === "soldier" ? COLORS.primary : COLORS.secondary);
      this.kingBtn.setColor(me?.role === "king" ? COLORS.primary : COLORS.secondary);
      this.workerBtn.setColor(me?.role === "worker" ? COLORS.primary : COLORS.secondary);
    }

    if (this.readyBtn) {
      if (me?.ready) {
        this.readyBtn.setLabel("READY!");
        this.readyBtn.setEnabled(false);
      } else {
        this.readyBtn.setLabel("READY");
        this.readyBtn.setEnabled(true);
      }
    }

    if (state.phase === "countdown") {
      this.countdownText?.setVisible(true);
      this.countdownText?.setText(String(state.countdown));
      this.soldierBtn?.setVisible(false);
      this.kingBtn?.setVisible(false);
      this.workerBtn?.setVisible(false);
      this.readyBtn?.setVisible(false);
      this.startBtn?.setVisible(false);
    }

    if (state.phase === "gameover") {
      if (this.onChangeCleanup) {
        this.onChangeCleanup();
        this.onChangeCleanup = undefined;
      }
      this.scene.start("GameScene", { room: this.room });
    }
  }
}
