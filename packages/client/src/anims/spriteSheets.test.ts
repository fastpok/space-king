import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  KING_ANIM_SHEETS,
  SOLDIER_ANIM_SHEETS,
  WORKER_ANIM_SHEETS,
} from "./characterAnims";

// Guards the contract between the generated PNGs and the sheet definitions:
// if a generator run changes a frame count or frame size, this fails before
// the game renders garbage.

const CLIENT_ROOT = new URL("../../public/", import.meta.url);

function readPngSize(path: string): { width: number; height: number } {
  const file = new URL(path.replace(/^\//, ""), CLIENT_ROOT);
  const buffer = readFileSync(file);
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

interface Sheet {
  key: string;
  path: string;
  frameW: number;
  frameH: number;
  frames: number;
}

// Worker's attack clip reuses its idle sheet, so dedupe by key.
const BY_KEY = new Map<string, Sheet>();
for (const roleSheets of [SOLDIER_ANIM_SHEETS, KING_ANIM_SHEETS, WORKER_ANIM_SHEETS]) {
  for (const teamSheets of Object.values(roleSheets)) {
    for (const sheet of Object.values(teamSheets) as Sheet[]) {
      BY_KEY.set(sheet.key, sheet);
    }
  }
}
const SHEETS = [...BY_KEY.values()];

describe("character sprite sheets", () => {
  it.each(SHEETS.map((sheet) => [sheet.key, sheet] as const))(
    "%s matches its declared frame grid",
    (_key, sheet) => {
      const { width, height } = readPngSize(sheet.path);
      expect(width).toBe(sheet.frames * sheet.frameW);
      expect(height).toBe(sheet.frameH);
    },
  );
});
