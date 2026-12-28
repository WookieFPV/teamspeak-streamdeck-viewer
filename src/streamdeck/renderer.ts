/**
 * Pure SVG builders for the key images. No rasterizer, no HID, no env access —
 * everything varies through parameters so this is unit-testable
 * (see `renderer.test.ts`). The I/O side lives in `deck.ts`.
 */
import type { FittedName } from "./fitName";

export interface FontSettings {
  family: string;
  afkSizePx: number;
}

const xmlEscapes: Record<string, string> = {
  "<": "&lt;",
  ">": "&gt;",
  "&": "&amp;",
  '"': "&quot;",
  "'": "&apos;",
};

/** nicknames are user-controlled; never interpolate them raw into svg */
export const escapeXml = (value: string): string =>
  value.replace(/[<>&"']/g, (ch) => xmlEscapes[ch] ?? ch);

/** a bold line of text on its own, to measure how wide it renders */
export const buildMeasureSvg = (
  text: string,
  family: string,
  sizePx: number,
): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><text font-family="${escapeXml(family)}" font-size="${sizePx}px" font-weight="bold" y="40" fill="#fff">${escapeXml(text)}</text></svg>`;

export const buildKeySvg = (opts: {
  name: FittedName;
  subText: string;
  pixelSize: number;
  fonts: FontSettings;
}): string =>
  // coordinates are relative to the key resolution: hardcoded x=40/y=40
  // only fit an 80px key
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${opts.pixelSize} ${opts.pixelSize}">
    ${opts.name.lines
      .map(
        (line, i, lines) => `<text
      font-family="${escapeXml(opts.fonts.family)}"
      font-size="${opts.name.sizePx}px"
      font-weight="bold"
      x="${opts.pixelSize / 2}"
      y="${opts.pixelSize * 0.5 - (lines.length - 1 - i) * opts.name.sizePx * 1.15}"
      fill="#fff"
      text-anchor="middle"
    >${escapeXml(line)}
    </text>`,
      )
      .join("\n    ")}
    <text
      font-family="${escapeXml(opts.fonts.family)}"
      font-size="${opts.fonts.afkSizePx}px"
      x="${opts.pixelSize / 2}"
      y="${opts.pixelSize * 0.75}"
      fill="#fff"
      text-anchor="middle"
    >${escapeXml(opts.subText)}
    </text>
  </svg>`;

export const buildClockSvg = (opts: {
  char: string;
  pixelSize: number;
  family: string;
  /** watchdog incidents to flag: draws a red dot (and the count if > 1) */
  incidentCount?: number;
}): string => {
  const count = opts.incidentCount ?? 0;
  const size = opts.pixelSize;
  const incident =
    count > 0
      ? `<circle cx="${size / 2}" cy="${size * 0.9}" r="${size * 0.045}" fill="#f00" />${
          count > 1
            ? `<text font-family="${escapeXml(opts.family)}" font-size="${size * 0.14}px" font-weight="bold" x="${size * 0.58}" y="${size * 0.945}" fill="#f00">${count}</text>`
            : ""
        }`
      : "";
  // the old hardcoded 50px was tuned for an 80px Mini key - keep that ratio
  // so other key resolutions scale the glyph instead of shrinking it
  const fontSizePx = opts.pixelSize * 0.625;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${opts.pixelSize} ${opts.pixelSize}">
    <text
      font-family="${escapeXml(opts.family)}"
      font-size="${fontSizePx}px"
      font-weight="bold"
      dx="50%"
      dy="75%"
      fill="#fff"
      text-anchor="middle"
    >${escapeXml(opts.char)}
    </text>${incident}
  </svg>`;
};
