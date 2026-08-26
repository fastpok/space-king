import Phaser from "phaser";

const TILE = 16;

export const TILESET_KEY = "forest-terrain";
export const TILESET_TILE_COUNT = 3;

type RGB = readonly [number, number, number];

const GRASS_LIGHT: RGB = [146, 212, 92];
const GRASS: RGB = [93, 168, 58];
const GRASS_DARK: RGB = [63, 122, 42];
const GRASS_DEEP: RGB = [45, 90, 30];
const DIRT: RGB = [138, 90, 58];
const DIRT_DARK: RGB = [107, 67, 41];
const DIRT_LIGHT: RGB = [160, 107, 69];
const STONE: RGB = [146, 138, 122];
const STONE_DARK: RGB = [112, 106, 94];

function hash(x: number, y: number, seed: number): number {
  let h = (seed ^ (x * 374761393) ^ (y * 668265263)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = (h ^ (h >>> 16)) >>> 0;
  return h / 4294967296;
}

function setPx(tex: Phaser.Textures.CanvasTexture, x: number, y: number, c: RGB): void {
  tex.setPixel(x, y, c[0], c[1], c[2], 255);
}

function dirtColor(x: number, y: number, variant: number): RGB {
  const stoneCell = hash(Math.floor(x / 2), Math.floor(y / 2), variant + 101);
  if (stoneCell > 0.9) return STONE;
  if (stoneCell < 0.06) return STONE_DARK;

  const l = hash(x, y, variant + 303);
  if (l > 0.9) return DIRT_LIGHT;
  if (l < 0.08) return DIRT_DARK;
  return DIRT;
}

function drawDirt(tex: Phaser.Textures.CanvasTexture, ox: number, variant: number): void {
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) {
      setPx(tex, ox + x, y, dirtColor(x, y, variant));
    }
  }
}

function drawGrassCap(tex: Phaser.Textures.CanvasTexture, ox: number): void {
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) {
      setPx(tex, ox + x, y, dirtColor(x, y, 0));
    }
  }

  for (let x = 0; x < TILE; x++) {
    const gh = 4 + Math.round(hash(x, 0, 7) * 2);
    for (let y = 0; y < gh; y++) {
      let c = GRASS;
      if (y === 0) c = GRASS_LIGHT;
      else if (y === gh - 1) c = GRASS_DARK;
      setPx(tex, ox + x, y, c);
    }
    if (hash(x, 1, 7) > 0.72) {
      setPx(tex, ox + x, gh, GRASS_DEEP);
    }
  }
}

export function generateTileset(scene: Phaser.Scene): string {
  if (scene.textures.exists(TILESET_KEY)) return TILESET_KEY;

  const tex = scene.textures.createCanvas(TILESET_KEY, TILESET_TILE_COUNT * TILE, TILE);
  if (!tex) return TILESET_KEY;

  drawGrassCap(tex, 0);
  drawDirt(tex, TILE, 1);
  drawDirt(tex, TILE * 2, 2);

  tex.refresh();
  return TILESET_KEY;
}

export const RESOURCE_KEY = "resource-gem";

const GEM_CORE: RGB = [255, 221, 90];
const GEM_LIGHT: RGB = [255, 245, 180];
const GEM_DARK: RGB = [200, 140, 30];

// Small procedurally-drawn diamond, same CanvasTexture approach as the
// tileset above -- a placeholder that can be swapped for PixelLab art later
// without touching any calling code (texture key stays the same).
export function generateResourceTexture(scene: Phaser.Scene): string {
  if (scene.textures.exists(RESOURCE_KEY)) return RESOURCE_KEY;

  const size = 12;
  const tex = scene.textures.createCanvas(RESOURCE_KEY, size, size);
  if (!tex) return RESOURCE_KEY;

  const mid = (size - 1) / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = Math.abs(x - mid) / mid;
      const dy = Math.abs(y - mid) / mid;
      const dist = dx + dy;
      if (dist > 1) continue;
      const c = dist < 0.35 ? GEM_LIGHT : dist < 0.75 ? GEM_CORE : GEM_DARK;
      setPx(tex, x, y, c);
    }
  }

  tex.refresh();
  return RESOURCE_KEY;
}
