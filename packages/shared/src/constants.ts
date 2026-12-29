export const TICK_RATE = 1 / 60;
export const SNAPSHOT_RATE = 50;

export const GRAVITY = 600;

// Jetpack-style flight: holding jump applies constant thrust (no stamina),
// releasing it falls back to normal gravity.
export const FLY_THRUST = 900;
export const MAX_ASCEND_SPEED = 220;
export const MAX_FALL_SPEED = 380;

// Attack is a downward dash: vy is pinned to DASH_SPEED for DASH_DURATION_MS.
// The hitbox is a "blade" zone below the body's feet (width = body width,
// height = ATTACK_HITBOX_REACH), not the body itself (see MatchEngine's
// dash-hit tracking).
export const DASH_SPEED = 500;
export const DASH_DURATION_MS = 350;
export const ATTACK_HITBOX_REACH = 28;

// Everyone is a one-hit kill (Killer Queen style) -- HP/damage don't
// differentiate roles. King is slower, bigger, and is the military
// win-condition target instead.
export const SOLDIER_HP = 1;
export const SOLDIER_DAMAGE = 1;
export const SOLDIER_SPEED = 150;
export const SOLDIER_HITBOX_WIDTH = 36;
export const SOLDIER_HITBOX_HEIGHT = 62;
// Extra transparent space keeps blades inside the strip when facing either way.
export const SOLDIER_FRAME_WIDTH = 96;
export const SOLDIER_FRAME_HEIGHT = 64;
// Attack sheet uses a taller canvas (same width) so the blade has room to
// extend below the feet instead of getting cut off at the frame edge.
export const SOLDIER_ATTACK_FRAME_HEIGHT = 104;

export const KING_HP = 1;
export const KING_DAMAGE = 1;
export const KING_SPEED = 100;
export const KING_HITBOX_WIDTH = 44;
export const KING_HITBOX_HEIGHT = 76;
export const KING_FRAME_WIDTH = 112;
export const KING_FRAME_HEIGHT = 80;
// See SOLDIER_ATTACK_FRAME_HEIGHT -- same reasoning, King's own scale.
export const KING_ATTACK_FRAME_HEIGHT = 120;

// Workers and kings can carry resources. No jetpack (a plain
// ground jump instead) and unarmed (no dash-attack) -- still a one-hit kill
// like everyone else. Same GRAVITY as before, so this reproduces the exact
// pre-flight jump arc (~150px apex).
export const WORKER_HP = 1;
export const WORKER_DAMAGE = 0;
export const WORKER_SPEED = 170;
export const WORKER_JUMP_VELOCITY = -425;
export const WORKER_HITBOX_WIDTH = 32;
export const WORKER_HITBOX_HEIGHT = 56;
export const WORKER_FRAME_WIDTH = 56;
export const WORKER_FRAME_HEIGHT = 56;

// Military victory: kill the enemy King this many times (Killer Queen's
// "three eggs"), not a generic kill-score.
export const KING_KILLS_TO_WIN = 3;
export const ATTACK_COOLDOWN = 900;
export const RESPAWN_TIME = 3000;
export const COUNTDOWN_DURATION = 3;

export const ATTACK_KEYS = ["j", "о"];

// Room capacity and bot fill target. Both are per-room limits, not balance
// tuning: a full lobby is 4 v 4, and bots never push a team past 4 players.
export const ROOM_MAX_PLAYERS = 8;
export const TEAM_FILL_TARGET = 4;

export const MAP_WIDTH = 1280;
export const MAP_HEIGHT = 720;
export const TILE_SIZE = 16;

// Economic victory: Worker and King ferry resources to their own team's base
// zone near their spawn edge (see ROLE_CONFIG.canCarry -- Soldier can't).
// Fixed pool, no respawn: the map starts with exactly RESOURCE_COUNT
// resources and never spawns more -- a delivered resource is gone for the
// rest of the match, and one dropped by a killed carrier just stays where it
// fell (see MatchEngine.updateResources).
export const RESOURCE_COUNT = 4;
export const RESOURCE_WIN_SCORE = 3;
export const RESOURCE_PICKUP_RADIUS = 20;
export const BASE_ZONE_WIDTH = 100;
// Vertical extent of the base delivery zone, measured up from the floor --
// matches the cargo terminal height so delivery requires actually
// touching the marker, not just being anywhere above its x-range.
export const BASE_ZONE_HEIGHT = 88;
