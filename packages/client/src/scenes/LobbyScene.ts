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

// Vertical layout for the in-room screen. The BLUE/GOLD rosters sit in two
// side-by-side columns (see refreshInRoomUI) so a full 8-player room doesn't
// need twice the vertical space; the rows below are repositioned dynamically
// each refresh to clear whichever column is currently taller.
const STATS_Y = 90;
const COLUMN_Y = 150;
const COLUMN_OFFSET = 190;
const CONTROLS_GAP = 30; // roster columns -> team header
// Center-to-center distance between a header label and the button row next
// to it. Sized for clearance on both edges: button half-height (22) + header
// half-height (~10) + a visible gap (10) = 42, so titles never touch buttons.
const HEADER_BUTTON_GAP = 42;
// Center-to-center distance between two stacked button rows with no header
// between them (role -> ready -> start).
const BUTTON_ROW_GAP = BUTTON_SIZE.height + SPACING.buttonGap;
const COUNTDOWN_Y = 460;

// Placement for the rows at creation time, before refreshInRoomUI has
// measured the rosters and repositioned them for real (see the *Y consts
// computed there).
const INITIAL_TEAM_HEADER_Y = COLUMN_Y + CONTROLS_GAP;
const INITIAL_TEAM_BUTTONS_Y = INITIAL_TEAM_HEADER_Y + HEADER_BUTTON_GAP;
const INITIAL_ROLE_HEADER_Y = INITIAL_TEAM_BUTTONS_Y + HEADER_BUTTON_GAP;
const INITIAL_ROLE_BUTTONS_Y = INITIAL_ROLE_HEADER_Y + HEADER_BUTTON_GAP;
const INITIAL_READY_Y = INITIAL_ROLE_BUTTONS_Y + BUTTON_ROW_GAP;

export class LobbyScene extends Phaser.Scene {
  private client?: Client;
  private room?: Room<GameRoomState>;
  private roomListItems: RoomListItem[] = [];
  private statusText?: Label;
  private matchStatsText?: Label;
  private blueColumnText?: Label;
  private goldColumnText?: Label;
  private teamHeaderText?: Label;
  private roleHeaderText?: Label;
  private countdownText?: Label;
  private readyBtn?: Button;
  private startBtn?: Button;
  private joinBtn?: Button;
  private refreshBtn?: Button;
  private createBtn?: Button;
  private soldierBtn?: Button;
  private kingBtn?: Button;
  private workerBtn?: Button;
  private blueTeamBtn?: Button;
  private goldTeamBtn?: Button;
  private onChangeCleanup?: () => void;
  // True when this client joined a room that was already past the lobby
  // phase (countdown/playing). Late joiners get a team/role picker + an
  // explicit JOIN GAME button instead of the ready/start flow, and the
  // auto-transition-to-GameScene on phase "playing" is suppressed for them
  // until they confirm, so they always get a chance to pick before entering.
  private lateJoin = false;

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
    this.joinBtn = undefined;
    this.refreshBtn = undefined;
    this.createBtn = undefined;
    this.soldierBtn = undefined;
    this.kingBtn = undefined;
    this.workerBtn = undefined;
    this.blueTeamBtn = undefined;
    this.goldTeamBtn = undefined;
    this.onChangeCleanup = undefined;
    this.lateJoin = false;

    const cx = this.scale.width / 2;

    new Label(this, cx, 24, "LOBBY", "heading");

    this.statusText = new Label(this, cx, 58, "Loading rooms...", "body", COLORS.muted);

    this.matchStatsText = new Label(this, cx, STATS_Y, "", "body", COLORS.text);
    this.blueColumnText = new Label(this, cx - COLUMN_OFFSET, COLUMN_Y, "", "body", COLORS.secondary);
    this.goldColumnText = new Label(this, cx + COLUMN_OFFSET, COLUMN_Y, "", "body", COLORS.gold);
    this.teamHeaderText = new Label(this, cx, 0, "SELECT TEAM", "body", COLORS.muted);
    this.teamHeaderText.setVisible(false);
    this.roleHeaderText = new Label(this, cx, 0, "SELECT ROLE", "body", COLORS.muted);
    this.roleHeaderText.setVisible(false);

    this.countdownText = new Label(this, cx, COUNTDOWN_Y, "", "title", COLORS.warning);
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

    // room.state still holds schema defaults here (phase "lobby") --
    // joinById()/create() resolve on the JOIN_ROOM message, while the
    // ROOM_STATE snapshot with the room's real phase is a separate message
    // decoded slightly later. Reading state.phase synchronously at this
    // point would always misdetect a late join as a normal lobby join.
    // Wait for the first onStateChange (fired once ROOM_STATE lands) to
    // make that call instead.
    let initialized = false;
    const stateHandler = () => {
      if (!initialized) {
        initialized = true;
        this.lateJoin = room.state.phase !== "lobby";
        this.showTeamButtons();
        this.showRoleButtons();
        if (this.lateJoin) {
          this.showJoinButton();
        } else {
          this.showReadyButton();
          this.showStartButton();
        }
      }
      this.refreshInRoomUI();
    };
    room.onStateChange(stateHandler);
    this.onChangeCleanup = () => room.onStateChange.remove(stateHandler);
  }

  private clearRoomList() {
    for (const item of this.roomListItems) {
      if (item.active) item.destroy();
    }
    this.roomListItems = [];
    this.statusText?.setText("Joined room");
    this.statusText?.setColor(COLORS.muted);
  }

  private showTeamButtons() {
    this.blueTeamBtn?.destroy();
    this.goldTeamBtn?.destroy();
    const cx = this.scale.width / 2;
    const width = 120;
    const step = width + 8;

    this.blueTeamBtn = new Button(this, cx - step / 2, INITIAL_TEAM_BUTTONS_Y, "BLUE", {
      width,
      variant: "secondary",
      onClick: () => this.room?.send("selectTeam", { team: "blue" }),
    });

    this.goldTeamBtn = new Button(this, cx + step / 2, INITIAL_TEAM_BUTTONS_Y, "GOLD", {
      width,
      variant: "secondary",
      onClick: () => this.room?.send("selectTeam", { team: "gold" }),
    });
  }

  private showRoleButtons() {
    this.kingBtn?.destroy();
    this.soldierBtn?.destroy();
    this.workerBtn?.destroy();
    const cx = this.scale.width / 2;
    const width = 100;
    const step = width + 8;

    this.kingBtn = new Button(this, cx - step, INITIAL_ROLE_BUTTONS_Y, "KING", {
      width,
      variant: "secondary",
      onClick: () => this.room?.send("selectRole", { role: "king" }),
    });

    this.soldierBtn = new Button(this, cx, INITIAL_ROLE_BUTTONS_Y, "SOLDIER", {
      width,
      variant: "secondary",
      onClick: () => this.room?.send("selectRole", { role: "soldier" }),
    });

    this.workerBtn = new Button(this, cx + step, INITIAL_ROLE_BUTTONS_Y, "WORKER", {
      width,
      variant: "secondary",
      onClick: () => this.room?.send("selectRole", { role: "worker" }),
    });
  }

  private showReadyButton() {
    this.readyBtn?.destroy();
    const cx = this.scale.width / 2;

    this.readyBtn = new Button(this, cx, INITIAL_READY_Y, "READY", {
      variant: "primary",
      onClick: () => {
        this.room?.send("ready", { ready: true });
      },
    });
  }

  private showStartButton() {
    this.startBtn?.destroy();
    const cx = this.scale.width / 2;

    this.startBtn = new Button(this, cx, INITIAL_READY_Y + BUTTON_ROW_GAP, "START GAME", {
      variant: "danger",
      onClick: () => {
        this.room?.send("startGame", {});
      },
    });
  }

  private showJoinButton() {
    this.joinBtn?.destroy();
    const cx = this.scale.width / 2;

    this.joinBtn = new Button(this, cx, INITIAL_READY_Y, "JOIN GAME", {
      variant: "primary",
      onClick: () => {
        if (!this.room) return;
        this.lateJoin = false;
        this.room.send("confirmJoin", {});
        if (this.onChangeCleanup) {
          this.onChangeCleanup();
          this.onChangeCleanup = undefined;
        }
        this.scene.start("GameScene", { room: this.room });
      },
    });
  }

  private refreshInRoomUI() {
    if (!this.room) return;
    const state = this.room.state;

    // Players who were already in the lobby when the round started ride the
    // countdown through to "playing" automatically. Late joiners (lateJoin)
    // get to pick team/role first and confirm via the JOIN GAME button
    // instead (see showJoinButton), so they're excluded from the auto-jump.
    if (state.phase === "playing" && !this.lateJoin) {
      if (this.onChangeCleanup) {
        this.onChangeCleanup();
        this.onChangeCleanup = undefined;
      }
      this.scene.start("GameScene", { room: this.room });
      return;
    }

    const counts = {
      blue: { king: 0, soldier: 0, worker: 0 },
      gold: { king: 0, soldier: 0, worker: 0 },
    };
    const columnRows = { blue: [] as string[], gold: [] as string[] };
    state.players.forEach((p) => {
      const teamCounts = p.team === "blue" ? counts.blue : p.team === "gold" ? counts.gold : undefined;
      const columnRow = p.team === "blue" ? columnRows.blue : p.team === "gold" ? columnRows.gold : undefined;
      if (!teamCounts || !columnRow) return;
      if (p.role in teamCounts) teamCounts[p.role as keyof typeof teamCounts]++;

      const me = p.id === this.room!.sessionId ? " (you)" : "";
      const ready = p.ready ? "[READY]" : "[...]";
      columnRow.push(`${p.role.toUpperCase()} ${ready}${me}`);
    });

    this.statusText?.setColor(COLORS.text);

    this.matchStatsText?.setText(
      [
        `Score  BLUE ${state.blueScore} - ${state.goldScore} GOLD`,
        `Resources  BLUE ${state.blueResources} - ${state.goldResources} GOLD`,
      ].join("\n"),
    );

    this.blueColumnText?.setText(
      [
        "BLUE",
        `King:${counts.blue.king}  Soldier:${counts.blue.soldier}  Worker:${counts.blue.worker}`,
        "",
        ...(columnRows.blue.length > 0 ? columnRows.blue : ["(empty)"]),
      ].join("\n"),
    );
    this.goldColumnText?.setText(
      [
        "GOLD",
        `King:${counts.gold.king}  Soldier:${counts.gold.soldier}  Worker:${counts.gold.worker}`,
        "",
        ...(columnRows.gold.length > 0 ? columnRows.gold : ["(empty)"]),
      ].join("\n"),
    );

    const colHeight = Math.max(this.blueColumnText?.height ?? 0, this.goldColumnText?.height ?? 0);
    const teamHeaderY = COLUMN_Y + colHeight / 2 + CONTROLS_GAP;
    const teamButtonsY = teamHeaderY + HEADER_BUTTON_GAP;
    const roleHeaderY = teamButtonsY + HEADER_BUTTON_GAP;
    const roleButtonsY = roleHeaderY + HEADER_BUTTON_GAP;
    const readyY = roleButtonsY + BUTTON_ROW_GAP;
    const startY = readyY + BUTTON_ROW_GAP;

    this.blueTeamBtn?.setY(teamButtonsY);
    this.goldTeamBtn?.setY(teamButtonsY);
    this.kingBtn?.setY(roleButtonsY);
    this.soldierBtn?.setY(roleButtonsY);
    this.workerBtn?.setY(roleButtonsY);
    this.readyBtn?.setY(readyY);
    this.startBtn?.setY(startY);
    this.joinBtn?.setY(readyY);

    // Headers only make sense while the selection buttons they label exist.
    const showSelectionUI = !!this.blueTeamBtn;
    this.teamHeaderText?.setY(teamHeaderY);
    this.teamHeaderText?.setVisible(showSelectionUI);
    this.roleHeaderText?.setY(roleHeaderY);
    this.roleHeaderText?.setVisible(showSelectionUI);

    const me = state.players.get(this.room.sessionId);

    if (this.blueTeamBtn && this.goldTeamBtn) {
      this.blueTeamBtn.setColor(me?.team === "blue" ? COLORS.primary : COLORS.secondary);
      this.goldTeamBtn.setColor(me?.team === "gold" ? COLORS.primary : COLORS.secondary);
    }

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
      // Players riding their own lobby's countdown just watch it tick down --
      // hide the pickers they already used. A late joiner arriving mid-
      // countdown still needs the picker (and JOIN GAME) since they never
      // got a lobby phase of their own to pick in.
      if (!this.lateJoin) {
        this.teamHeaderText?.setVisible(false);
        this.roleHeaderText?.setVisible(false);
        this.blueTeamBtn?.setVisible(false);
        this.goldTeamBtn?.setVisible(false);
        this.soldierBtn?.setVisible(false);
        this.kingBtn?.setVisible(false);
        this.workerBtn?.setVisible(false);
        this.readyBtn?.setVisible(false);
        this.startBtn?.setVisible(false);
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
