import { Resvg } from "@resvg/resvg-js";
import type { Colors } from "./colors";
import type { ResolvedFont } from "./fonts";
import { buildMeasureSvg } from "./renderer";

export const BACKGROUNDS: Record<Colors, string> = {
  black: "rgb(0,0,0)",
  blue: "rgb(63,72,204)",
  light_blue: "rgb(0,162,232)",
  red: "rgb(193,0,29)",
  orange: "rgb(255,127,39)",
};

const resvgFont = (font: ResolvedFont) => ({
  loadSystemFonts: false,
  fontFiles: font.files,
  defaultFontFamily: font.family,
});

/** width in px of a bold line of text */
export const measureText = (
  text: string,
  sizePx: number,
  font: ResolvedFont,
): number =>
  new Resvg(buildMeasureSvg(text, font.family, sizePx), {
    font: resvgFont(font),
  }).getBBox()?.width ?? 0;

/** Renders a key svg onto a solid background, as raw rgba pixels. */
export const rasterize = (
  svg: string,
  background: Colors,
  font: ResolvedFont,
): Buffer =>
  Buffer.from(
    new Resvg(svg, {
      background: BACKGROUNDS[background],
      font: resvgFont(font),
    }).render().pixels,
  );
