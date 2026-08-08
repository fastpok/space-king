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
  private readyBtn?: Phaser.GameObjects.Text;
  private startBtn?: Phaser.GameObjects.Text;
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

    const backBtn = this.add.text(cx, this.scale.height - 15, "[ BACK ]", {
      fontSize: "14px",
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

    this.add.text(cx, 15, "LOBBY", {
      fontSize: "18px",
      color: "#ffcc00",
      fontFamily: "monospace",
      fontStyle: "bold",
    }).setOrigin(0.5);

    this.statusText = this.add.text(cx, 35, "Loading rooms...", {
      fontSize: "8px",
      color: "#667788",
      fontFamily: "monospace",
    }).setOrigin(0.5);

    this.countdownText = this.add.text(cx, 225, "", {
      fontSize: "28px",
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

    this.refreshBtn = this.add.text(cx, 52, "[ REFRESH ]", {
      fontSize: "8px",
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

    this.createBtn = this.add.text(cx, 68, "[ CREATE ROOM ]", {
      fontSize: "10px",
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
      const cx = this.scale.width / 2;
      let y = 88;

      for (const r of rooms) {
        const phase = r.metadata?.phase ?? "lobby";
        const playerCount = r.metadata?.playerCount ?? r.clients;
        const joinable = phase === "lobby";

        const label = `${joinable ? ">" : " "} [${playerCount}/${r.maxClients}] ${phase.toUpperCase()}  ID:${r.roomId.slice(0, 8)}`;

        const t = this.add.text(cx, y, label, {
          fontSize: "8px",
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
        y += 16;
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
    this.showReadyButton();
    this.showStartButton();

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

  private showReadyButton() {
    this.readyBtn?.destroy();

    const cx = this.scale.width / 2;

    this.readyBtn = this.add.text(cx, 140, "[ READY ]", {
      fontSize: "12px",
      color: "#44ff44",
      fontFamily: "monospace",
      fontStyle: "bold",
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });

    this.readyBtn.on("pointerdown", () => {
      this.room?.send("ready", { ready: true });
    });
  }

  private showStartButton() {
    this.startBtn?.destroy();

    const cx = this.scale.width / 2;

    this.startBtn = this.add.text(cx, 165, "[ START GAME ]", {
      fontSize: "11px",
      color: "#ff6644",
      fontFamily: "monospace",
      fontStyle: "bold",
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });

    this.startBtn.on("pointerover", () => this.startBtn?.setColor("#ffaa88"));
    this.startBtn.on("pointerout", () => this.startBtn?.setColor("#ff6644"));
    this.startBtn.on("pointerdown", () => {
      this.room?.send("startGame", {});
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
      playerList.push(`${p.team.toUpperCase()} ${ready}${me}`);
    });

    this.statusText.setText(
      playerList.length > 0 ? `Players:\n  ${playerList.join("\n  ")}` : "Waiting for players..."
    );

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
