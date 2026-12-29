import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CHARACTER_SHEETS } from "./characterAnims";

const CLIENT_ROOT = new URL("../../public/", import.meta.url);

function readPngSize(path: string): { width: number; height: number } {
  const file = new URL(path.replace(/^\//, ""), CLIENT_ROOT);
  const buffer = readFileSync(file);
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

describe("character sprite sheets", () => {
  it("registers each of the 28 clips once", () => {
    expect(CHARACTER_SHEETS).toHaveLength(28);
    expect(new Set(CHARACTER_SHEETS.map((sheet) => sheet.animationKey)).size).toBe(28);
    expect(new Set(CHARACTER_SHEETS.map((sheet) => sheet.path)).size).toBe(28);
  });

  it.each(CHARACTER_SHEETS.map((sheet) => [sheet.key, sheet] as const))(
    "%s matches its declared frame grid",
    (_key, sheet) => {
      const { width, height } = readPngSize(sheet.path);
      expect(width).toBe(sheet.frames * sheet.frameW);
      expect(height).toBe(sheet.frameH);
    },
  );
});
