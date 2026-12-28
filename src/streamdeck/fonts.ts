import { execFileSync } from "node:child_process";

export interface ResolvedFont {
  /** the family name to use in the svg, as the font file spells it */
  family: string;
  /** regular and bold */
  files: string[];
}

const fcMatch = (pattern: string): { file: string; family: string } => {
  const out = execFileSync(
    "fc-match",
    ["-f", "%{file}\n%{family[0]}", pattern],
    { encoding: "utf8" },
  );
  const [file, family] = out.split("\n");
  if (!file || !family) throw new Error(`no font matches "${pattern}"`);
  return { file, family };
};

/**
 * Looks up the font files for a STREAMDECK_FONT family name with fontconfig,
 * which falls back to the closest installed font for unknown names. resvg gets
 * just these files: letting it load all system fonts would scan them on every
 * key paint.
 */
export const resolveFont = (name: string): ResolvedFont => {
  try {
    const regular = fcMatch(name);
    const bold = fcMatch(`${name}:bold`);
    return { family: regular.family, files: [regular.file, bold.file] };
  } catch (error) {
    throw new Error(
      `cannot find font files for STREAMDECK_FONT="${name}". Install fontconfig and a font, ` +
        `e.g. "apt-get install fontconfig fonts-dejavu-core" (${String(error)})`,
    );
  }
};
