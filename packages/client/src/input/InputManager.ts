export interface InputState {
  left: boolean;
  right: boolean;
  jump: boolean;
  attack: boolean;
}

const GAME_KEYS = new Set([
  "a",
  "ArrowLeft",
  "d",
  "ArrowRight",
  "w",
  " ",
  "ArrowUp",
  "j",
  "ф",
  "в",
  "ц",
  "о",
]);

export class InputManager {
  private keys = new Map<string, boolean>();
  private leftKeys: string[];
  private rightKeys: string[];
  private jumpKeys: string[];
  private attackKeys: string[];
  private onKeyDown: (e: KeyboardEvent) => void;
  private onKeyUp: (e: KeyboardEvent) => void;
  private onBlur: () => void;
  private onVisibilityChange: () => void;
  private touchState?: () => InputState;

  constructor(
    leftKeys: string[],
    rightKeys: string[],
    jumpKeys: string[],
    attackKeys: string[],
    touchState?: () => InputState,
  ) {
    this.leftKeys = leftKeys;
    this.rightKeys = rightKeys;
    this.jumpKeys = jumpKeys;
    this.attackKeys = attackKeys;
    this.touchState = touchState;

    this.onKeyDown = (e: KeyboardEvent) => {
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (GAME_KEYS.has(key)) {
        e.preventDefault();
      }
      this.keys.set(key, true);
    };

    this.onKeyUp = (e: KeyboardEvent) => {
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (GAME_KEYS.has(key)) {
        e.preventDefault();
      }
      this.keys.set(key, false);
    };

    this.onBlur = () => {
      this.keys.clear();
    };
    this.onVisibilityChange = () => {
      if (document.hidden) this.keys.clear();
    };

    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("blur", this.onBlur);
    document.addEventListener("visibilitychange", this.onVisibilityChange);
  }

  getState(): InputState {
    const touch = this.touchState?.();
    return {
      left: this.leftKeys.some((k) => this.keys.get(k)) || touch?.left === true,
      right: this.rightKeys.some((k) => this.keys.get(k)) || touch?.right === true,
      jump: this.jumpKeys.some((k) => this.keys.get(k)) || touch?.jump === true,
      attack: this.attackKeys.some((k) => this.keys.get(k)) || touch?.attack === true,
    };
  }

  destroy(): void {
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("blur", this.onBlur);
    document.removeEventListener("visibilitychange", this.onVisibilityChange);
  }
}
