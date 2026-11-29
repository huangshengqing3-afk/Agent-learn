import { figureRows } from "./ascii-figure";
import { figureBounds, knotBounds } from "./project-scene";

export type PosterGlyph = { char: string; x: number; y: number; ink: string };

export function createStudioPoster(width: number, height: number) {
  const frame = figureBounds(width, height);
  const knot = knotBounds(width, height);
  const cellWidth = frame.w / 84;
  const cellHeight = frame.h / figureRows.length;
  const font = `600 ${(cellWidth * 1.76).toFixed(2)}px ui-monospace, "SFMono-Regular", Consolas, monospace`;
  const glyphs: PosterGlyph[] = [];
  const inks: Record<string, string> = {};
  for (const [shades, color] of [
    [".,:;", "#a39e93"],
    ["-=+it", "#817c74"],
    ["xuvoncz", "#59544e"],
    ["XYUJCLQ0", "#37332e"],
    ["MWB#%@", "#191816"],
  ]) {
    for (const shade of shades) inks[shade] = color;
  }
  figureRows.forEach((line, row) => {
    for (let column = 0; column < line.length; column++) {
      if (line[column] === " ") continue;
      const x = frame.x + column * cellWidth;
      const y = frame.y + row * cellHeight;
      const distance = Math.hypot(
        x + cellWidth / 2 - knot.x,
        y + cellHeight / 2 - knot.y,
      );
      // Let the full winding read through the ink, with a soft transition
      // back to the figure's usual weight at the edge of the coil.
      const coverage = Math.max(
        0,
        Math.min(1, (19 * knot.scale - distance) / cellHeight),
      );
      const ink = inks[line[column]] ?? "#514b44";
      glyphs.push({
        char: line[column],
        ink:
          coverage > 0
            ? ink + Math.round(255 - 146 * coverage).toString(16)
            : ink,
        x,
        y,
      });
    }
  });
  return { font, glyphs };
}

export type StudioPoster = ReturnType<typeof createStudioPoster>;
