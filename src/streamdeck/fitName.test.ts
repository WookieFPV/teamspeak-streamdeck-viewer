import { describe, expect, test } from "bun:test";
import { fitName } from "./fitName";

// every character is 0.6em wide: 80px fit 8 characters at 16px
const opts = {
  measure: (text: string, sizePx: number) => [...text].length * sizePx * 0.6,
  maxWidth: 80,
  sizePx: 16,
  minSizePx: 11,
};

describe("fitName", () => {
  test("keeps short names on one line at full size", () => {
    expect(fitName("Wookie", opts)).toEqual({ lines: ["Wookie"], sizePx: 16 });
    expect(fitName("Al Bo", opts).lines).toEqual(["Al Bo"]);
    expect(fitName("", opts)).toEqual({ lines: [""], sizePx: 16 });
  });

  test("splits at the space that keeps the text biggest", () => {
    expect(fitName("Speed Demon", opts)).toEqual({
      lines: ["Speed", "Demon"],
      sizePx: 16,
    });
    expect(fitName("A Bc Defghij", opts).lines).toEqual(["A Bc", "Defghij"]);
  });

  test("shrinks a single long word", () => {
    const { lines, sizePx } = fitName("Bartholomew", opts);
    expect(lines).toEqual(["Bartholomew"]);
    expect(sizePx).toBeLessThan(16);
    expect(sizePx).toBeGreaterThanOrEqual(11);
  });

  test("splits a word that would get too small", () => {
    expect(fitName("Donaudampfschiff", opts)).toEqual({
      lines: ["Donaudam", "pfschiff"],
      sizePx: 16,
    });
  });

  test("cuts names that never fit, without tearing emoji apart", () => {
    const { lines, sizePx } = fitName("😀".repeat(60), opts);
    expect(sizePx).toBe(11);
    expect(lines).toEqual(["😀".repeat(12), `${"😀".repeat(11)}…`]);
  });

  test("cuts only the end of long names, at whole words if possible", () => {
    expect(fitName("The Very Long Nickname Indeed", opts).lines).toEqual([
      "The Very",
      "Long Nickna…",
    ]);
  });
});
