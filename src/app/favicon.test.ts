import { readFileSync } from "node:fs";
import sharp from "sharp";
import { expect, it } from "vitest";

it("embeds 32-bit RGBA frames that Turbopack can decode", async () => {
  const ico = readFileSync(new URL("./favicon.ico", import.meta.url));
  const count = ico.readUInt16LE(4);
  expect(count).toBeGreaterThan(0);
  for (let i = 0; i < count; i++) {
    const entry = 6 + i * 16;
    const offset = ico.readUInt32LE(entry + 12);
    const length = ico.readUInt32LE(entry + 8);
    const frame = await sharp(ico.subarray(offset, offset + length)).metadata();
    expect(frame).toMatchObject({ format: "png", channels: 4, hasAlpha: true });
    expect(ico.readUInt16LE(entry + 6)).toBe(32);
  }
});
