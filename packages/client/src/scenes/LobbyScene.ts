import Phaser from "phaser";
import { Client, type Room } from "@colyseus/sdk";
import { type GameRoomState } from "@slayer-king/shared";

interface RoomInfo {
  roomId: string;
  clients: number;
  maxClients: number;
  metadata?: { phase: string; playerCount: number };
}

export class LobbyScene extends Phaser.Scene {
  private client?: Client;
  private room?: Room<GameRoomState>;
  private roomListTexts: Phaser.GameObjects.Text[] = [];
  private statusText!: Phaser.GameObjects.Text;
  private countdownText!: Phaser.GameObjects.Text;
  private roleSelect?: { kingBtn: Phaser.GameObjects.Text; soldierBtn: Phaser.GameObjects.Text };
  private readyBtn?: Phaser.GameObjects.Text;
  private refreshBtn?: Phaser.GameObjects.Text;
  private createBtn?: Phaser.GameObjects.Text;
  private onChangeCleanup?: () => void;

  constructor() {
    super("LobbyScene");
  }

  init(data: { client?: Client; room?: Room<GameRoomState> }) {
    this.client = data.client!;
    this.room = data.room;
  }

  create() {
    const cx = this.scale.width / 2;

    const backBtn = this.add.text(cx, this.scale.height - 30, "[ BACK ]", {
      fontSize: "28px",
      color: "#44ff44",
      fontFamily: "monospace",
      fontStyle: "bold",
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });

    backBtn.on("pointerover", () => backBtn.setColor("#88ff88"));
    backBtn.on("pointerout", () => backBtn.setColor("#44ff44"));
    backBtn.on("pointerdown", async () => {
      if (this.room) {
        await this.room.leave(true);
        this.room = undefined;
      }
      this.scene.start("MenuScene");
    });

    this.add.text(cx, 30, "LOBBY", {
      fontSize: "36px",
      color: "#ffcc00",
      fontFamily: "monospace",
      fontStyle: "bold",
    }).setOrigin(0.5);

    this.statusText = this.add.text(cx, 70, "Loading rooms...", {
      fontSize: "14px",
      color: "#667788",
      fontFamily: "monospace",
    }).setOrigin(0.5);

    this.countdownText = this.add.text(cx, 500, "", {
      fontSize: "56px",
      color: "#ffaa00",
      fontFamily: "monospace",
      fontStyle: "bold",
    }).setOrigin(0.5).setVisible(false);

    this.events.once("shutdown", () => {
      if (this.onChangeCleanup) this.onChangeCleanup();
    });

    if (this.room) {
      this.onJoinedRoom(this.room);
      return;
    }

    this.refreshBtn = this.add.text(cx, 105, "[ REFRESH ]", {
      fontSize: "14px",
      color: "#4488ff",
      fontFamily: "monospace",
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });

    this.refreshBtn.on("pointerdown", () => {
      this.fetchRooms();
    });

    this.createCreateButton();
    this.fetchRooms();
  }

  private createCreateButton() {
    const cx = this.scale.width / 2;

    this.createBtn = this.add.text(cx, 135, "[ CREATE ROOM ]", {
      fontSize: "18px",
      color: "#44ff44",
      fontFamily: "monospace",
      fontStyle: "bold",
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });

    this.createBtn.on("pointerover", () => this.createBtn?.setColor("#88ff88"));
    this.createBtn.on("pointerout", () => this.createBtn?.setColor("#44ff44"));

    this.createBtn.on("pointerdown", async () => {
      this.createBtn?.setText("[ CREATING... ]");
      this.createBtn?.setColor("#888888");
      try {
        const { GameRoomState } = await import("@slayer-king/shared");
        const room = await this.client?.create("game", {}, GameRoomState);
        if (room) this.onJoinedRoom(room);
        else {
          this.createBtn?.setText("[ CREATE ROOM ]");
          this.createBtn?.setColor("#ff4444");
        }
      } catch {
        this.createBtn?.setText("[ CREATE ROOM ]");
        this.createBtn?.setColor("#ff4444");
      }
    });
  }

  private async fetchRooms() {
    this.statusText.setText("Loading rooms...");

    this.roomListTexts.forEach((t) => t.destroy());
    this.roomListTexts = [];

    try {
      const res = await fetch("/rooms");
      const rooms: RoomInfo[] = await res.json();

      if (rooms.length === 0) {
        this.statusText.setText("No rooms found. Create one!");
        return;
      }

      this.statusText.setText(`${rooms.length} room(s) available:`);
      let y = 175;

      for (const r of rooms) {
        const phase = r.metadata?.phase ?? "lobby";
        const playerCount = r.metadata?.playerCount ?? r.clients;
        const joinable = phase === "lobby";

        const label = `${joinable ? ">" : " "} [${playerCount}/${r.maxClients}] ${phase.toUpperCase()}  ID:${r.roomId.slice(0, 8)}`;

        const t = this.add.text(592, y, label, {
          fontSize: "15px",
          color: joinable ? "#44ccff" : "#555555",
          fontFamily: "monospace",
        }).setOrigin(0.5);

        if (joinable) {
          t.setInteractive({ useHandCursor: true });
          t.on("pointerover", () => t.setColor("#88ddff"));
          t.on("pointerout", () => t.setColor("#44ccff"));
          t.on("pointerdown", async () => {
            t.setText("[ JOINING... ]");
            t.setColor("#888888");
            try {
              const { GameRoomState } = await import("@slayer-king/shared");
              const room = await this.client?.joinById(r.roomId, {}, GameRoomState);
              if (room) this.onJoinedRoom(room);
              else { t.setText(label); t.setColor("#ff4444"); }
            } catch {
              t.setText(label);
              t.setColor("#ff4444");
            }
          });
        }

        this.roomListTexts.push(t);
        y += 30;
      }
    } catch {
      this.statusText.setText("Failed to fetch rooms");
    }
  }

  private onJoinedRoom(room: Room<GameRoomState>) {
    this.room = room;
    this.clearRoomList();
    this.refreshBtn?.destroy();
    this.createBtn?.destroy();
    this.showRoleUI();
    this.showReadyButton();

    const stateHandler = () => {
      this.refreshInRoomUI();
    };
    room.onStateChange(stateHandler);
    this.onChangeCleanup = () => room.onStateChange.remove(stateHandler);

    this.refreshInRoomUI();
  }

  private clearRoomList() {
    for (const t of this.roomListTexts) {
      if (t.active) t.destroy();
    }
    this.roomListTexts = [];
    this.statusText.setText("Joined room");
  }

  private showRoleUI() {
    this.roleSelect?.kingBtn.destroy();
    this.roleSelect?.soldierBtn.destroy();

    const cx = this.scale.width / 2;

    const kingBtn = this.add.text(cx - 90, 220, "[ KING ]", {
      fontSize: "18px",
      color: "#888888",
      fontFamily: "monospace",
      fontStyle: "bold",
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });

    const soldierBtn = this.add.text(cx + 90, 220, "[ SOLDIER ]", {
      fontSize: "18px",
      color: "#44ff44",
      fontFamily: "monospace",
      fontStyle: "bold",
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });

    kingBtn.on("pointerdown", () => {
      this.room?.send("selectRole", { role: "king" });
    });

    soldierBtn.on("pointerdown", () => {
      this.room?.send("selectRole", { role: "soldier" });
    });

    this.roleSelect = { kingBtn, soldierBtn };
  }

  private showReadyButton() {
    this.readyBtn?.destroy();

    const cx = this.scale.width / 2;

    this.readyBtn = this.add.text(cx, 280, "[ READY ]", {
      fontSize: "24px",
      color: "#44ff44",
      fontFamily: "monospace",
      fontStyle: "bold",
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });

    this.readyBtn.on("pointerdown", () => {
      this.room?.send("ready", { ready: true });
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

    this.statusText.setText(
      playerList.length > 0 ? `Players:\n  ${playerList.join("\n  ")}` : "Waiting for players..."
    );

    if (this.roleSelect) {
      const me = state.players.get(this.room.sessionId);
      if (me) {
        this.roleSelect.kingBtn.setColor(me.role === "king" ? "#ffcc00" : "#888888");
        this.roleSelect.soldierBtn.setColor(me.role === "soldier" ? "#ffcc00" : "#888888");
      }
    }

    if (this.readyBtn) {
      const me = state.players.get(this.room.sessionId);
      if (me?.ready) {
        this.readyBtn.setText("[ READY! ]");
        this.readyBtn.setColor("#888888");
        this.readyBtn.disableInteractive();
      } else {
        this.readyBtn.setText("[ READY ]");
        this.readyBtn.setColor("#44ff44");
      }
    }

    if (state.phase === "countdown") {
      this.countdownText.setVisible(true);
      this.countdownText.setText(String(state.countdown));
      this.readyBtn?.setVisible(false);
      if (this.roleSelect) {
        this.roleSelect.kingBtn.setVisible(false);
        this.roleSelect.soldierBtn.setVisible(false);
      }
      if (state.countdown <= 3 && state.countdown > 0) {
        this.countdownText.setColor("#ff4444");
      }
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
