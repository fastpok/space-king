import { BUTTON_SIZE, COLORS } from "../theme";
import { Plate } from "./Plate";
import { UiText } from "./UiText";
import {
  Clickable,
  type Component,
  Hoverable,
  Interactive,
  type InteractiveConfig,
} from "./vendor";

export type PlateButtonVariant = "primary" | "secondary" | "danger";

const VARIANT_COLORS: Record<PlateButtonVariant, string> = {
  primary: COLORS.primary,
  secondary: COLORS.secondary,
  danger: COLORS.danger,
};

export type PlateButtonConfig = InteractiveConfig & {
  text: string;
  variant?: PlateButtonVariant;
  large?: boolean;
  selected?: boolean;
  onFocus?: () => void;
  onClick?: () => void;
};

/** PixUI-layout button with the same procedural plate look as the legacy UI Button. */
export class PlateButton extends Interactive {
  private readonly plate: Plate;
  private readonly label: UiText;
  private readonly baseColor: string;
  private selected: boolean;
  private focused = false;
  private hovered = false;
  private pressed = false;

  constructor(parent: Component, cfg: PlateButtonConfig) {
    const {
      text,
      variant = "primary",
      large = false,
      selected = false,
      onFocus,
      onClick,
      ...layout
    } = cfg;
    const height = layout.height ?? BUTTON_SIZE.height;
    super(parent, {
      width: BUTTON_SIZE.width,
      height: BUTTON_SIZE.height,
      justifyContent: "center",
      alignItems: "center",
      ...layout,
    });
    this.baseColor = VARIANT_COLORS[variant];
    this.selected = selected;

    this.plate = this.add(Plate, { inset: 0, surface: selected ? "selected" : "normal" });
    this.label = this.add(UiText, {
      text,
      variant: height >= 80 ? "title" : large ? "heading" : "button",
      color: selected ? COLORS.text : this.baseColor,
    });
    this.internal.setName(text);

    this.addBehaviour(
      new Clickable({
        onClick: () => onClick?.(),
        onUpdate: (pressed) => {
          this.pressed = pressed;
          this.refresh();
        },
      }),
    );
    this.addBehaviour(
      new Hoverable({
        onUpdate: (hovered) => {
          this.hovered = hovered;
          if (hovered) {
            if (onFocus) onFocus();
            else this.focused = true;
          } else if (!onFocus) {
            this.focused = false;
          }
          this.refresh();
        },
      }),
    );

    const onLayout = this.node.onLayout;
    this.node.onLayout = (rect, depth) => {
      onLayout?.(rect, depth);
      this.refresh();
    };
    this.refresh();
  }

  setLabel(text: string): this {
    this.label.text = text;
    this.internal.setName(text);
    return this;
  }

  setEnabled(enabled: boolean): this {
    this.enabled = enabled;
    return this;
  }

  setSelected(selected: boolean): this {
    if (this.selected === selected) return this;
    this.selected = selected;
    this.refresh();
    return this;
  }

  setFocused(focused: boolean): this {
    if (this.focused === focused) return this;
    this.focused = focused;
    this.refresh();
    return this;
  }

  protected onEnabledChange(): void {
    this.refresh();
  }

  private refresh(): void {
    if (!this.enabled) {
      this.plate.setSurface(this.selected ? "selected" : "normal");
      this.plate.setAlpha(0.6);
      this.label.setColor(COLORS.dim);
      this.label.setAlpha(0.6);
      return;
    }

    const state = this.pressed ? "pressed" : this.focused || this.hovered ? "hover" : "normal";
    const surface = state === "normal" && this.selected ? "selected" : state;
    this.plate.setSurface(surface);
    this.plate.setAlpha(1);
    this.label.setColor(state === "normal" && !this.selected ? this.baseColor : COLORS.text);
    this.label.setAlpha(1);
  }
}
