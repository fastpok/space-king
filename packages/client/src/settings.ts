export interface GameSettings {
  showFps: boolean;
  showServerGhost: boolean;
  showHitboxes: boolean;
  showAttackHitboxes: boolean;
}

const STORAGE_KEY = "slayer-king-settings";

const DEFAULTS: GameSettings = {
  showFps: false,
  showServerGhost: false,
  showHitboxes: false,
  showAttackHitboxes: false,
};

let current: GameSettings = { ...DEFAULTS };

export function loadSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      current = { ...DEFAULTS, ...JSON.parse(raw) };
    }
  } catch {
    current = { ...DEFAULTS };
  }
  return current;
}

export function getSettings(): GameSettings {
  return current;
}

export function setSetting<K extends keyof GameSettings>(
  key: K,
  value: GameSettings[K],
): void {
  current[key] = value;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
  } catch {
    /* storage full or unavailable */
  }
}
