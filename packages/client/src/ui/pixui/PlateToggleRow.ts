import { COLORS, PLATE } from "../theme";
import { UiText } from "./UiText";
import {
  Clickable,
  type Component,
  Container,
  Hoverable,
  Interactive,
  type InteractiveConfig,
  Rectangle,
} from "./vendor";

export type PlateToggleRowConfig = InteractiveConfig & {
  label: string;
  hint: string;
  checked: boolean;
  onToggle: (value: boolean) => void;
};

/** PixUI-layout settings toggle row matching the legacy ToggleRow visual. */
export class PlateToggleRow extends Interactive {
  private readonly background: Rectangle;
  private readonly track: Rectangle;
  private readonly knob: Rectangle;
  private readonly stateLabel: UiText;
  private checked: boolean;
  private readonly onToggle: (value: boolean) => void;

  constructor(parent: Component, cfg: PlateToggleRowConfig) {
    const { label, hint, checked, onToggle, ...layout } = cfg;
    super(parent, {
      width: 688,
      height: 94,
      direction: "row",
      alignItems: "center",
      paddingX: 24,
      ...layout,
    });
    this.checked = checked;
    this.onToggle = onToggle;

    this.background = this.add(Rectangle, {
      inset: 0,
      fillColor: PLATE.button,
      zIndex: -1,
    });
    this.background.internal.setAlpha(0);

    const copy = this.add(Container, {
      direction: "column",
      gap: 8,
      grow: 1,
      alignItems: "start",
    });
    copy.add(UiText, { text: label, variant: "body" });
    copy.add(UiText, { text: hint, variant: "body", color: COLORS.muted });

    const right = this.add(Container, {
      direction: "row",
      gap: 20,
      alignItems: "center",
    });
    const stateSlot = right.add(Container, {
      width: 48,
      height: 24,
      direction: "row",
      justifyContent: "end",
      alignItems: "center",
    });
    this.stateLabel = stateSlot.add(UiText, { text: "", variant: "button" });

    const track = right.add(Container, { width: 64, height: 30 });
    this.track = track.add(Rectangle, { inset: 0, fillColor: PLATE.steel });
    this.knob = track.add(Rectangle, {
      left: 4,
      top: 4,
      width: 22,
      height: 22,
      fillColor: PLATE.edge,
    });

    this.addBehaviour(
      new Clickable({
        onClick: () => this.toggle(),
        onUpdate: () => undefined,
      }),
    );
    this.addBehaviour(
      new Hoverable({
        onUpdate: (hovered) => this.background.internal.setAlpha(hovered ? 1 : 0),
      }),
    );

    this.render();
  }

  private toggle(): void {
    this.checked = !this.checked;
    this.render();
    this.onToggle(this.checked);
  }

  private render(): void {
    const on = this.checked;
    this.stateLabel.text = on ? "ON" : "OFF";
    this.stateLabel.setColor(on ? COLORS.gold : COLORS.dim);
    this.track.internal.setFillStyle(on ? PLATE.crimson : PLATE.steel);
    this.knob.internal.setFillStyle(on ? PLATE.shine : PLATE.edge);
    this.knob.node.layout.left = on ? 38 : 4;
    this.knob.resolveLayout();
  }
}
