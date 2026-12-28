/**
 * Fits a nickname onto a key: one line at the normal size when possible,
 * otherwise two lines (split at a space) or a smaller font, whichever keeps
 * the text bigger. Names that are still too long are cut with "…". Text width
 * comes in through `measure`, so this is unit-testable without a font.
 */
export interface FittedName {
  lines: string[];
  sizePx: number;
}

export interface FitNameOptions {
  /** width of `text` in px at `sizePx` */
  measure: (text: string, sizePx: number) => number;
  maxWidth: number;
  /** preferred font size, never exceeded */
  sizePx: number;
  /** below this a name is split mid-word or cut instead of shrunk further */
  minSizePx: number;
}

const wordSplits = (name: string): string[][] => {
  const words = name.split(/\s+/).filter(Boolean);
  return words
    .slice(1)
    .map((_, i) => [
      words.slice(0, i + 1).join(" "),
      words.slice(i + 1).join(" "),
    ]);
};

const halves = (name: string): string[] => {
  // by code point, so emoji are not torn apart
  const chars = [...name];
  const middle = Math.ceil(chars.length / 2);
  return [chars.slice(0, middle).join(""), chars.slice(middle).join("")];
};

export const fitName = (name: string, opts: FitNameOptions): FittedName => {
  const widthOf = (text: string) => opts.measure(text, opts.sizePx);
  // text width scales linearly with the font size
  const fit = (lines: string[]): FittedName => {
    const widest = Math.max(...lines.map(widthOf));
    const scale = widest > opts.maxWidth ? opts.maxWidth / widest : 1;
    return { lines, sizePx: Math.floor(opts.sizePx * scale * 10) / 10 };
  };
  const biggest = (candidates: FittedName[]): FittedName =>
    candidates.reduce((a, b) => (b.sizePx > a.sizePx ? b : a));

  const trimmed = name.trim().replace(/\s+/g, " ");
  // earlier candidates win ties, so one line is preferred
  const best = biggest([[trimmed], ...wordSplits(trimmed)].map(fit));
  if (best.sizePx >= opts.minSizePx || [...trimmed].length < 2) return best;

  const split = biggest([best, fit(halves(trimmed))]);
  if (split.sizePx >= opts.minSizePx) return split;

  // still too long: fill the first line (whole words if possible) and cut the
  // rest at the end of the second
  const sizePx = Math.min(opts.minSizePx, opts.sizePx);
  const fits = (text: string) => opts.measure(text, sizePx) <= opts.maxWidth;
  const longestPrefix = (text: string, suffix = ""): string => {
    const chars = [...text];
    while (chars.length > 1 && !fits(chars.join("") + suffix)) chars.pop();
    return chars.join("");
  };
  const first =
    wordSplits(trimmed)
      .map(([head]) => head ?? "")
      .filter(fits)
      .at(-1) ?? longestPrefix(trimmed);
  const rest = trimmed.slice(first.length).trim();
  const second = fits(rest) ? rest : `${longestPrefix(rest, "…").trimEnd()}…`;
  return { lines: [first, second], sizePx };
};
