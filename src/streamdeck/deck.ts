import type { StreamDeck } from "@elgato-stream-deck/node";
import { config } from "~/config";
import { envVars } from "~/envVars";
import { countRecentIncidents } from "~/utils/incident";
import { logger } from "~/utils/logger";
import type { Colors } from "./colors";
import { type FittedName, fitName } from "./fitName";
import { resolveFont } from "./fonts";
import { measureText, rasterize } from "./rasterize";
import { buildClockSvg, buildKeySvg, type FontSettings } from "./renderer";

// once at startup, throws with a clear error when no font is installed
const font = resolveFont(envVars.STREAMDECK_FONT);

const fontSettings = (): FontSettings => ({
  family: font.family,
  afkSizePx: envVars.STREAMDECK_AFK_FONTSIZE,
});

export const buttonIndices = (streamDeck: StreamDeck): number[] =>
  streamDeck.CONTROLS.filter((c) => c.type === "button")
    .map((c) => c.index)
    .sort((a, b) => a - b);

export const buttonCount = (streamDeck: StreamDeck): number =>
  streamDeck.CONTROLS.filter((c) => c.type === "button").length;

// elgato-stream-deck v7 removed ICON_SIZE; the per-key resolution now lives
// on the button control definitions
const keyPixelSize = (streamDeck: StreamDeck, index: number): number => {
  const control = streamDeck.CONTROLS.find(
    (c) => c.type === "button" && c.index === index,
  );
  if (control?.type !== "button" || control.feedbackType !== "lcd") {
    throw new Error(`key ${index} does not support image fills`);
  }
  return control.pixelSize.width;
};

const fitToKey = (name: string, pixelSize: number): FittedName =>
  fitName(name, {
    measure: (text, sizePx) => measureText(text, sizePx, font),
    maxWidth: pixelSize * 0.96,
    sizePx: envVars.STREAMDECK_USER_FONTSIZE,
    minSizePx: pixelSize * 0.14,
  });

const paintSvg = async (
  streamDeck: StreamDeck,
  index: number,
  background: Colors,
  svg: string,
): Promise<boolean> => {
  try {
    const finalBuffer = rasterize(svg, background, font);
    await streamDeck.fillKeyBuffer(index, finalBuffer, { format: "rgba" });
    return true;
  } catch (error) {
    logger.error(error);
    // false so the diff cache doesn't treat a failed paint as up to date and
    // skip the key forever
    return false;
  }
};

/**
 * Per-key content hashes. The poll loop repaints every 1s while the main user
 * is online, but keys almost never change (idle minutes tick, talking flags
 * flip). Each skipped key saves a render + HID fill on a Pi Zero 2W.
 * The hash covers everything visible on the key, so equal hash == equal image.
 */
const keyContentHash = new Map<number, string>();

export const isKeyUpToDate = (index: number, hash: string): boolean =>
  keyContentHash.get(index) === hash;

export const markKeyPainted = (index: number, hash: string): void => {
  keyContentHash.set(index, hash);
};

/** Fresh device (reconnect) or foreign content (status screen) invalidates everything. */
export const invalidatePaintCaches = (): void => {
  keyContentHash.clear();
};

/** generic labeled tile (status messages, boot steps, errors, ...) */
export const paintKey = async (
  streamDeck: StreamDeck,
  index: number,
  opts: { label: string; color: Colors; subText?: string },
) =>
  paintSvg(
    streamDeck,
    index,
    opts.color,
    buildKeySvg({
      name: fitToKey(opts.label, keyPixelSize(streamDeck, index)),
      subText: opts.subText ?? "",
      pixelSize: keyPixelSize(streamDeck, index),
      fonts: fontSettings(),
    }),
  );

/** one client tile; the color follows the client's state (see colors.ts) */
export const paintClientKey = async (
  streamDeck: StreamDeck,
  index: number,
  opts: { name: string; color: Colors; afkText: string },
) =>
  paintSvg(
    streamDeck,
    index,
    opts.color,
    buildKeySvg({
      name: fitToKey(opts.name, keyPixelSize(streamDeck, index)),
      subText: opts.afkText,
      pixelSize: keyPixelSize(streamDeck, index),
      fonts: fontSettings(),
    }),
  );

export const clearKeys = async (
  streamDeck: StreamDeck,
  indices: readonly number[],
) => {
  await Promise.all(indices.map((index) => streamDeck.clearKey(index)));
};

export const drawClock = async (
  streamDeck: StreamDeck,
  keyIndices: readonly [number, number, number],
) => {
  try {
    const date = new Date();
    const hours = date.getHours().toString().padStart(2, "0");
    const mins = date.getMinutes().toString().padStart(2, "0");

    await Promise.all([
      renderChar(streamDeck, hours, keyIndices[0]),
      renderChar(streamDeck, ":", keyIndices[1]),
      renderChar(streamDeck, mins, keyIndices[2]),
    ]);
  } catch (error) {
    logger.error(error);
  }
};

// incidents only appear when the process restarts, so a slow refresh is
// plenty (it also lets old ones age out of the indicator while running)
let incidentCache = { at: 0, count: 0 };
const recentIncidents = (): number => {
  const now = Date.now();
  if (now - incidentCache.at > 10 * 60 * 1000) {
    incidentCache = {
      at: now,
      count: countRecentIncidents(config.incidentIndicatorDays, now),
    };
  }
  return incidentCache.count;
};

const renderChar = async (
  streamDeck: StreamDeck,
  char: string,
  index: number,
): Promise<void> => {
  // hours/minutes only change once a minute and ":" never does - without this
  // the 1s loop re-composites the clock 60x per visible minute change
  // only the ":" key carries the incident dot, so only its image depends on it
  const incidentCount = char === ":" ? recentIncidents() : 0;
  const hash = `clock:${char}:${incidentCount}`;
  if (isKeyUpToDate(index, hash)) return;
  const fonts = fontSettings();
  const ok = await paintSvg(
    streamDeck,
    index,
    "black",
    buildClockSvg({
      char,
      pixelSize: keyPixelSize(streamDeck, index),
      family: fonts.family,
      incidentCount,
    }),
  );
  if (ok) markKeyPainted(index, hash);
};
