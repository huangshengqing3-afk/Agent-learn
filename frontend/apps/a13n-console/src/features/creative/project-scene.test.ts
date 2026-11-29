import { expect, it } from "vitest";
import { figureRows } from "./ascii-figure";
import { figureBounds, knotBounds, projectLayout } from "./project-scene";

it.each([
  [1150, 422],
  [1440, 660],
  [390, 481],
  [320, 380],
])(
  "fits up to ten projects and connects each poster behind the head at %i by %i",
  (width, height) => {
    const figure = figureBounds(width, height);
    const knot = knotBounds(width, height);
    const headRows = figureRows.slice(0, 15);
    const left = Math.min(...headRows.map((line) => line.search(/\S/)));
    const right = Math.max(...headRows.map((line) => line.trimEnd().length));
    const midline = figure.x + (figure.w * (left + right)) / (2 * 84);
    expect(knot.x).toBeCloseTo(midline);
    const headHeight = (figure.h * headRows.length) / figureRows.length;
    expect(knot.y).toBeCloseTo(figure.y + headHeight / 2);
    for (let count = 0; count <= 12; count++) {
      const cards = projectLayout(width, height, count);
      expect(cards).toHaveLength(Math.min(count, 10));
      for (const { x, y, w, socketX, socketY } of cards) {
        expect(x - w / 2).toBeGreaterThan(0);
        expect(x + w / 2).toBeLessThan(width);
        expect(y - w * (339 / 537)).toBeGreaterThan(0);
        expect(socketX).toBeGreaterThan(figure.x + 0.41 * figure.w);
        expect(socketX).toBeLessThan(figure.x + 0.59 * figure.w);
        expect(socketY).toBeGreaterThan(figure.y);
        expect(socketY).toBeLessThan(figure.y + headHeight);
      }
    }
  },
);

it("brings three sharp covers forward and rotates through all six fixed cable sockets", () => {
  const start = projectLayout(1150, 422, 6);
  for (let phase = -1; phase <= 6; phase++) {
    const cards = projectLayout(1150, 422, 6, phase);
    const front = cards[(phase + 6) % 6];
    expect(front.x).toBeCloseTo(575);
    expect(front.w).toBe(Math.max(...cards.map((c) => c.w)));
    expect(cards.filter((c) => c.blur === 0)).toHaveLength(3);
    expect(cards.filter((c) => c.blur > 1 && c.opacity < 0.8)).toHaveLength(3);
    expect(cards.map((c) => [c.socketX, c.socketY])).toEqual(
      start.map((c) => [c.socketX, c.socketY]),
    );
  }
});
