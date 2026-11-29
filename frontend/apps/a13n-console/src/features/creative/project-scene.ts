import { figureRows } from "./ascii-figure";
import { windings } from "./cable-windings";

export const projectLimit = 10;

export function figureBounds(width: number, height: number) {
  const h = Math.min(height * 0.465, width * 0.78);
  const w = (h * 474) / 517;
  return { x: (width - w) / 2, y: height * 0.978 - h, w, h };
}

export function knotBounds(width: number, height: number) {
  const head = figureBounds(width, height);
  const scale = Math.min(head.w / 215, 1);
  // The head fills the first fifteen rows, centred on the figure’s midline.
  return {
    x: head.x + head.w / 2,
    y: head.y + (head.h * 7.5) / figureRows.length,
    scale,
  };
}

const cableColors = [
  "#716458",
  "#657e77",
  "#b47959",
  "#766d85",
  "#637570",
  "#a27763",
];

// Project one horizontal ring into screen space. A shared pivot keeps each cable
// attached while its poster travels in front of or behind its neighbours.
export function projectLayout(
  width: number,
  height: number,
  count: number,
  phase = 0,
) {
  const n = Math.min(count, projectLimit);
  const knot = knotBounds(width, height);
  const radius = Math.min(width * 0.5, height * 1.42);
  const frontWidth = 0.9 * Math.min(height * 0.66, width * 0.42, 537);
  return Array.from({ length: n }, (_, i) => {
    const theta = ((i - phase) / n) * Math.PI * 2;
    const side = Math.sin(theta);
    const depth = Math.cos(theta);
    const scale = 1 / (1 + (1 - depth) * 0.65);
    const x = width / 2 + side * radius * scale;
    const y = height * (0.188 + 0.304 * (1 + depth) * 0.5);
    const w = frontWidth * scale;
    const strand = windings[i].entry;
    const socketX = knot.x + strand.x * knot.scale;
    const socketY = knot.y + strand.y * knot.scale;
    const behind = Math.max(0, -depth);
    return {
      x,
      y,
      w,
      socketX,
      socketY,
      depth,
      yaw: -side * 26,
      blur: behind * 3.4,
      opacity: 1 - behind * 0.58,
      color: cableColors[i % cableColors.length],
    };
  });
}
