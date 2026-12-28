import { describe, expect, test } from "bun:test";
import { type Colors, colors } from "./colors";
import { resolveFont } from "./fonts";
import { BACKGROUNDS, measureText, rasterize } from "./rasterize";
import { buildClockSvg, buildKeySvg } from "./renderer";

const font = resolveFont("sans-serif");
const keySvg = (name: string) =>
  buildKeySvg({
    name: { lines: [name], sizePx: 16 },
    subText: "",
    pixelSize: 80,
    fonts: { family: font.family, afkSizePx: 14 },
  });

/** pixels that differ from the top-left (background) pixel */
const drawnPixels = (pixels: Buffer): number => {
  let count = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels.compare(pixels, 0, 4, i, i + 4) !== 0) count++;
  }
  return count;
};

describe("rasterize", () => {
  test("fills an empty key with each solid background", () => {
    for (const color of Object.keys(colors) as Colors[]) {
      const pixels = rasterize(keySvg(""), color, font);
      expect(pixels.length).toBe(80 * 80 * 4);
      expect(drawnPixels(pixels)).toBe(0);
      expect(BACKGROUNDS[color]).toBe(
        `rgb(${pixels[0]},${pixels[1]},${pixels[2]})`,
      );
      expect(pixels[3]).toBe(255);
    }
  });

  test("draws names and the clock with a real font", () => {
    const wide = drawnPixels(rasterize(keySvg("WWWW"), "blue", font));
    const narrow = drawnPixels(rasterize(keySvg("iiii"), "blue", font));
    expect(narrow).toBeGreaterThan(20);
    // a missing font draws nothing, or the same box for every letter
    expect(wide).toBeGreaterThan(narrow);

    const clock = buildClockSvg({
      char: "21",
      pixelSize: 80,
      family: font.family,
    });
    expect(drawnPixels(rasterize(clock, "black", font))).toBeGreaterThan(400);
  });
});

test("measures text width", () => {
  const one = measureText("W", 16, font);
  expect(one).toBeGreaterThan(8);
  expect(measureText("WWWW", 16, font)).toBeGreaterThan(one * 3.5);
  expect(measureText("", 16, font)).toBe(0);
});

test("unknown font names fall back to an installed font", () => {
  const fallback = resolveFont("NoSuchFont");
  expect(fallback.files).toHaveLength(2);
  expect(fallback.family).not.toBe("");
});
