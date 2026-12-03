// Procedural sprite sheet generator. Run with:
//   node scripts/sprites/generate.mjs
//   node scripts/sprites/generate.mjs --role soldier --team blue --anim idle
//
// Writes the same file layout the client already loads, so no client code
// changes are needed when the art changes.

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { encodePng } from "./png.mjs";
import { poseFor } from "./poses.mjs";
import { renderFigure } from "./rig.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..", "..");
const SPRITES_DIR = join(ROOT, "packages/client/public/assets/sprites");
const PREVIEW_DIR = join(ROOT, "screenshots/dev");

// Logical art is half the frame size (32x32 inside 64x64, and so on); the
// generator upscales by 2 with nearest-neighbour so every art pixel lands on
// an exact 2x2 block.
const SCALE = 2;
const ROLES = ["worker", "soldier", "king"];
const TEAMS = ["blue", "gold"];

export const SHEETS = {
  worker: {
    frameW: 56,
    frameH: 56,
    attackH: 56,
    frames: { idle: 4, walk: 6, air: 6, death: 5 },
  },
  soldier: {
    frameW: 64,
    frameH: 64,
    attackH: 104,
    frames: { idle: 4, walk: 6, air: 8, attack: 4, death: 5 },
  },
  king: {
    frameW: 80,
    frameH: 80,
    attackH: 120,
    frames: { idle: 4, walk: 6, air: 8, attack: 4, death: 5 },
  },
};

function upscale(source, width, height, scale) {
  const outWidth = width * scale;
  const outHeight = height * scale;
  const out = Buffer.alloc(outWidth * outHeight * 4);
  for (let y = 0; y < outHeight; y += 1) {
    const sy = Math.floor(y / scale);
    for (let x = 0; x < outWidth; x += 1) {
      const sx = Math.floor(x / scale);
      const si = (sy * width + sx) * 4;
      const di = (y * outWidth + x) * 4;
      out[di] = source[si];
      out[di + 1] = source[si + 1];
      out[di + 2] = source[si + 2];
      out[di + 3] = source[si + 3];
    }
  }
  return out;
}

function blit(target, targetWidth, source, sourceWidth, sourceHeight, ox, oy) {
  for (let y = 0; y < sourceHeight; y += 1) {
    const from = y * sourceWidth * 4;
    const to = ((oy + y) * targetWidth + ox) * 4;
    source.copy(target, to, from, from + sourceWidth * 4);
  }
}

function frameSize(role, anim) {
  const sheet = SHEETS[role];
  return {
    width: sheet.frameW / 2,
    height: (anim === "attack" ? sheet.attackH : sheet.frameH) / 2,
    feetY: sheet.frameH / 2,
    outputW: sheet.frameW,
    outputH: anim === "attack" ? sheet.attackH : sheet.frameH,
  };
}

function renderFrame(role, team, anim, index, count) {
  const size = frameSize(role, anim);
  const pose = poseFor(role, anim, index, count);
  const raster = renderFigure(role, team, pose, size);
  return { ...size, rgba: raster.shade() };
}

function buildSheet(role, team, anim, count) {
  const size = frameSize(role, anim);
  const sheetWidth = size.outputW * count;
  const strip = Buffer.alloc(sheetWidth * size.outputH * 4);

  for (let index = 0; index < count; index += 1) {
    const frame = renderFrame(role, team, anim, index, count);
    const scaled = upscale(frame.rgba, frame.width, frame.height, SCALE);
    blit(strip, sheetWidth, scaled, size.outputW, size.outputH, index * size.outputW, 0);
  }

  return { buffer: strip, width: sheetWidth, height: size.outputH };
}

function buildPreview(role, team) {
  const entries = Object.entries(SHEETS[role].frames);
  const frames = entries.flatMap(([anim, count]) =>
    Array.from({ length: count }, (_, index) => ({
      anim,
      frame: renderFrame(role, team, anim, index, count),
    })),
  );

  const gap = 2;
  const width = Math.max(...frames.map(({ frame }) => frame.width)) + gap * 2;
  const height = frames.reduce((sum, { frame }) => sum + frame.height + gap, gap);
  const canvas = Buffer.alloc(width * height * SCALE * SCALE * 4);
  const scale = SCALE;

  let y = gap;
  for (const { frame } of frames) {
    const scaled = upscale(frame.rgba, frame.width, frame.height, scale);
    blit(canvas, width * scale, scaled, frame.width * scale, frame.height * scale, gap * scale, y * scale);
    y += frame.height + gap;
  }
  return { buffer: canvas, width: width * scale, height: height * scale };
}

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg.startsWith("--")) continue;
    const key = arg.slice(2);
    const value = argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[++i] : true;
    args[key] = value;
  }
  return args;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const roles = args.role ? [args.role] : ROLES;
  const teams = args.team ? [args.team] : TEAMS;
  const previewOnly = Boolean(args["preview-only"]);
  mkdirSync(PREVIEW_DIR, { recursive: true });

  for (const role of roles) {
    if (!SHEETS[role]) throw new Error(`unknown role: ${role}`);
    for (const team of teams) {
      if (!TEAMS.includes(team)) throw new Error(`unknown team: ${team}`);
      const anims = args.anim ? [args.anim] : Object.keys(SHEETS[role].frames);

      for (const anim of anims) {
        const count = SHEETS[role].frames[anim];
        if (!count) {
          console.log(`skip ${role}-${team}/${anim} (no sheet for this role)`);
          continue;
        }
        const sheet = buildSheet(role, team, anim, count);
        if (!previewOnly) {
          const dir = join(SPRITES_DIR, `${role}-${team}`);
          mkdirSync(dir, { recursive: true });
          const file = join(dir, `${anim}.png`);
          writeFileSync(file, encodePng(sheet.width, sheet.height, sheet.buffer));
          console.log(
            `wrote ${role}-${team}/${anim}.png ${sheet.width}x${sheet.height} (${count} frames)`,
          );
        }
      }

      const preview = buildPreview(role, team);
      const previewFile = join(PREVIEW_DIR, `sprites-${role}-${team}.png`);
      writeFileSync(previewFile, encodePng(preview.width, preview.height, preview.buffer));
      console.log(`preview ${previewFile} ${preview.width}x${preview.height}`);
    }
  }

}

main();
