export const GAMEOVER_DURATION_MS = 5000;

export interface TimerTick {
  remainingMs: number;
  finished: boolean;
}

// Shared by the countdown and the post-match gameover timer. The caller keeps
// the returned `remainingMs`; nothing is clamped so a single long frame cannot
// skip more than one transition.
export function tickTimer(remainingMs: number, dtMs: number): TimerTick {
  const next = remainingMs - dtMs;
  return { remainingMs: next, finished: next <= 0 };
}
