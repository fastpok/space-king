import type { Room } from "@colyseus/sdk";
import {
  type GameRoomState,
  KING_KILLS_TO_WIN,
  RESOURCE_WIN_SCORE,
  type TeamKey,
} from "@space-king/shared";
import Phaser from "phaser";
import { COLORS } from "../ui";
import {
  Container,
  createUiMount,
  Plate,
  PlateButton,
  Rectangle,
  type SceneMount,
  UiImage,
  UiText,
} from "../ui/pixui";
import { ScorePanel } from "../ui/ScorePanel";

interface HudData {
  room: Room<GameRoomState>;
  onLeave: () => void;
}

export class HudScene extends Phaser.Scene {
  private room!: Room<GameRoomState>;
  private onLeave!: () => void;
  private mount!: SceneMount;
  private blueScore!: ScorePanel;
  private goldScore!: ScorePanel;
  private gameOverShown = false;

  constructor() {
    super("HudScene");
  }

  init(data: HudData) {
    this.room = data.room;
    this.onLeave = data.onLeave;
    this.gameOverShown = false;
  }

  create() {
    this.children.removeAll(true);
    this.mount = createUiMount(this);

    this.blueScore = this.mount.add(ScorePanel, {
      left: 170,
      top: 8,
      team: "blue",
      killsTarget: KING_KILLS_TO_WIN,
      resourcesTarget: RESOURCE_WIN_SCORE,
    });
    this.goldScore = this.mount.add(ScorePanel, {
      left: 830,
      top: 8,
      team: "gold",
      killsTarget: KING_KILLS_TO_WIN,
      resourcesTarget: RESOURCE_WIN_SCORE,
    });

    const sync = () => {
      const state = this.room.state;
      const localTeam = state.players.get(this.room.sessionId)?.team as TeamKey | undefined;
      this.blueScore.setScore(state.blueScore, state.blueResources);
      this.goldScore.setScore(state.goldScore, state.goldResources);
      this.blueScore.setPerspective(localTeam);
      this.goldScore.setPerspective(localTeam);
      if (state.phase === "gameover") {
        this.showGameOver(state.winner, state.winCondition);
      }
    };
    this.room.onStateChange(sync);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.room.onStateChange.remove(sync);
    });
    sync();
  }

  private showGameOver(winner: string, winCondition: string) {
    if (this.gameOverShown) return;
    this.gameOverShown = true;

    const overlay = this.mount.add(Container, {
      inset: 0,
      direction: "column",
      justifyContent: "center",
      alignItems: "center",
    });
    overlay.add(Rectangle, {
      inset: 0,
      fillColor: 0x080a18,
      fillAlpha: 0.8,
      zIndex: -1,
    });
    const dialog = overlay.add(Container, {
      width: 652,
      height: 448,
      direction: "column",
      justifyContent: "center",
      alignItems: "center",
      gap: 30,
    });
    dialog.add(Plate, { inset: 0, surface: "panel", zIndex: -1 });
    const condition = winCondition === "economic" ? "ECONOMIC VICTORY" : "MILITARY VICTORY";
    dialog.add(UiText, { text: condition, variant: "body", color: COLORS.muted });
    dialog.add(UiImage, { texture: `king-${winner}-idle`, scale: 2 });
    dialog.add(UiText, {
      text: `${winner.toUpperCase()} WINS!`,
      variant: "title",
      color: winner === "blue" ? COLORS.secondary : COLORS.gold,
    });
    dialog.add(PlateButton, {
      width: 280,
      height: 56,
      selected: true,
      text: "BACK TO LOBBY",
      onClick: () => this.onLeave(),
    });
    this.mount.resolveLayout();
  }
}
