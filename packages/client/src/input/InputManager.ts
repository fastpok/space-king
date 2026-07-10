export interface InputState {
  left: boolean;
  right: boolean;
  jump: boolean;
  attack: boolean;
}

const GAME_KEYS = new Set(["a", "ArrowLeft", "d", "ArrowRight", "w", " ", "ArrowUp", "j", "ф", "в", "ц", "о"]);

export class InputManager {
  private keys = new Map<string, boolean>();
  private leftKeys: string[];
  private rightKeys: string[];
  private jumpKeys: string[];
  private attackKeys: string[];
  private onKeyDown: (e: KeyboardEvent) => void;
  private onKeyUp: (e: KeyboardEvent) => void;

  constructor(leftKeys: string[], rightKeys: string[], jumpKeys: string[], attackKeys: string[]) {
    this.leftKeys = leftKeys;
    this.rightKeys = rightKeys;
    this.jumpKeys = jumpKeys;
    this.attackKeys = attackKeys;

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

    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
  }

  getState(): InputState {
    return {
      left: this.leftKeys.some((k) => this.keys.get(k)),
      right: this.rightKeys.some((k) => this.keys.get(k)),
      jump: this.jumpKeys.some((k) => this.keys.get(k)),
      attack: this.attackKeys.some((k) => this.keys.get(k)),
    };
  }

  destroy(): void {
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
  }
}
