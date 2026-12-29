export interface GameSettings {
  showFps: boolean;
  showServerGhost: boolean;
  showHitboxes: boolean;
  showAttackHitboxes: boolean;
}

const STORAGE_KEY = "space-king-settings";

const DEFAULTS: GameSettings = {
  showFps: false,
  showServerGhost: false,
  showHitboxes: false,
  showAttackHitboxes: false,
};

let current: GameSettings = { ...DEFAULTS };

export function loadSettings(): GameSettings {
  current = { ...DEFAULTS };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return current;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return current;
    const record = parsed as Record<string, unknown>;
    for (const key of Object.keys(DEFAULTS) as (keyof GameSettings)[]) {
      if (typeof record[key] === "boolean") {
        current[key] = record[key] as boolean;
      }
    }
  } catch {
    current = { ...DEFAULTS };
  }
  return current;
}

export function getSettings(): GameSettings {
  return current;
}

export function setSetting<K extends keyof GameSettings>(key: K, value: GameSettings[K]): void {
  current[key] = value;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
  } catch {
    /* storage full or unavailable */
  }
}
