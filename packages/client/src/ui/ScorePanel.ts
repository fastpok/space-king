import type { TeamKey } from "@space-king/shared";
import Phaser from "phaser";
import { RESOURCE_KEY } from "../render/arena";
import { Component, Container, Rectangle, UiImage, UiText } from "./pixui";
import { COLORS, PLATE } from "./theme";

const TEAM_STYLE: Record<TeamKey, { label: string; color: string; accent: number }> = {
  blue: { label: "BLUE", color: COLORS.secondary, accent: 0x88ccff },
  gold: { label: "GOLD", color: COLORS.gold, accent: 0xffcc62 },
};

function drawScoreFrame(g: Phaser.GameObjects.Graphics, width: number, height: number) {
  const w = width / 2;
  const h = height / 2;
  g.clear();

  function layer(inset: number, color: number, offset = 0) {
    const x = w - inset;
    const y = h - inset;
    const cut = 8;
    g.fillStyle(color).fillRect(-x + cut, offset - y, (x - cut) * 2, y * 2);
    for (let i = 0; i < cut; i += 2) {
      const corner = cut - i;
      for (const left of [-x + i, x - i - 2]) {
        g.fillRect(left, offset - y + corner, 2, (y - corner) * 2);
      }
    }
  }

  layer(0, PLATE.shadow, 4);
  layer(0, PLATE.shadow);
  layer(2, PLATE.steel);
  layer(4, PLATE.shadow);
  layer(6, PLATE.panel);
  g.fillStyle(PLATE.edge).fillRect(14 - w, 2 - h, width - 28, 2);
}

class ScoreFrame extends Component {
  private readonly graphics: Phaser.GameObjects.Graphics;

  constructor(parent: Component) {
    super(parent, { inset: 0, zIndex: -1 });
    this.graphics = new Phaser.GameObjects.Graphics(parent.displayHost.scene);
    parent.displayHost.add(this.graphics);
    this.graphics.setVisible(this.visible);
    this.node.onLayout = (rect, depth) => {
      this.graphics.setPosition(rect.x + rect.width / 2, rect.y + rect.height / 2).setDepth(depth);
      drawScoreFrame(this.graphics, rect.width, rect.height);
    };
  }

  protected onVisibilityChange(visible: boolean): void {
    this.graphics.setVisible(visible);
  }

  protected onDestroy(): void {
    this.graphics.destroy();
  }
}

export type ScorePanelConfig = {
  left: number;
  top: number;
  team: TeamKey;
  killsTarget: number;
  resourcesTarget: number;
};

/** Top-bar team score panel: identity, king kills and delivered crystals. */
export class ScorePanel extends Container {
  private readonly team: TeamKey;
  private readonly killsTarget: number;
  private readonly resourcesTarget: number;
  private readonly kills: UiText;
  private readonly resources: UiText;
  private readonly role: UiText;
  private readonly killPips: Rectangle[];
  private readonly resourcePips: Rectangle[];

  constructor(parent: Component, cfg: ScorePanelConfig) {
    super(parent, {
      left: cfg.left,
      top: cfg.top,
      width: 280,
      height: 56,
      direction: "row",
      alignItems: "center",
      paddingLeft: 12,
      paddingRight: 10,
      gap: 6,
    });
    this.team = cfg.team;
    this.killsTarget = cfg.killsTarget;
    this.resourcesTarget = cfg.resourcesTarget;
    const style = TEAM_STYLE[cfg.team];

    this.add(ScoreFrame);

    const identity = this.add(Container, {
      width: 54,
      direction: "column",
      alignItems: "start",
    });
    identity.add(UiText, {
      text: style.label,
      variant: "heading",
      fontSize: 18,
      color: style.color,
    });
    this.role = identity.add(UiText, {
      text: "",
      variant: "caption",
      fontSize: 12,
      color: COLORS.dim,
    });

    this.add(Rectangle, { width: 2, height: 32, fillColor: PLATE.steel });

    const kills = this.add(Container, {
      grow: 1,
      direction: "column",
      alignItems: "center",
      gap: 1,
    });
    kills.add(UiText, {
      text: "KING KILLS",
      variant: "caption",
      fontSize: 12,
      color: COLORS.muted,
    });
    this.kills = kills.add(UiText, {
      text: "",
      variant: "heading",
      fontSize: 18,
      color: COLORS.text,
    });
    this.killPips = this.addPips(kills, style.accent);

    const resources = this.add(Container, {
      grow: 1,
      direction: "column",
      alignItems: "center",
      gap: 1,
    });
    resources.add(UiText, {
      text: "CRYSTALS",
      variant: "caption",
      fontSize: 12,
      color: COLORS.muted,
    });
    const resourceValue = resources.add(Container, {
      direction: "row",
      alignItems: "center",
      gap: 3,
    });
    resourceValue.add(UiImage, { texture: RESOURCE_KEY, scale: 0.75 });
    this.resources = resourceValue.add(UiText, {
      text: "",
      variant: "heading",
      fontSize: 18,
      color: COLORS.text,
    });
    this.resourcePips = this.addPips(resources, style.accent);
  }

  private addPips(parent: Component, color: number): Rectangle[] {
    const row = parent.add(Container, {
      direction: "row",
      alignItems: "center",
      gap: 2,
      height: 3,
    });
    return [0, 1, 2].map(() => row.add(Rectangle, { width: 12, height: 3, fillColor: color }));
  }

  setScore(kills: number, resources: number): void {
    this.kills.text = `${kills}/${this.killsTarget}`;
    this.resources.text = `${resources}/${this.resourcesTarget}`;
    this.fillPips(this.killPips, kills);
    this.fillPips(this.resourcePips, resources);
  }

  setPerspective(localTeam?: TeamKey): void {
    const text = !localTeam ? "TEAM" : localTeam === this.team ? "YOU" : "ENEMY";
    if (this.role.text === text) return;
    this.role.text = text;
    this.role.setColor(localTeam === this.team ? COLORS.text : COLORS.dim);
  }

  private fillPips(pips: Rectangle[], value: number): void {
    const color = TEAM_STYLE[this.team].accent;
    pips.forEach((pip, index) => {
      pip.internal.setFillStyle(index < value ? color : PLATE.steel);
    });
  }
}
