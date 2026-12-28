import { Resvg } from "@resvg/resvg-js";
import type { Colors } from "./colors";
import type { ResolvedFont } from "./fonts";

export const BACKGROUNDS: Record<Colors, string> = {
  black: "rgb(0,0,0)",
  blue: "rgb(63,72,204)",
  light_blue: "rgb(0,162,232)",
  red: "rgb(193,0,29)",
  orange: "rgb(255,127,39)",
};

/** Renders a key svg onto a solid background, as raw rgba pixels. */
export const rasterize = (
  svg: string,
  background: Colors,
  font: ResolvedFont,
): Buffer =>
  Buffer.from(
    new Resvg(svg, {
      background: BACKGROUNDS[background],
      font: {
        loadSystemFonts: false,
        fontFiles: font.files,
        defaultFontFamily: font.family,
      },
    }).render().pixels,
  );
