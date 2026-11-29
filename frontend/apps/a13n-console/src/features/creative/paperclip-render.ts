// Folder coordinates, with the face at z=0 and its left cut edge at x=16.
type Point = readonly [number, number, number];
const bends: Point[][] = [
  [
    [20, 6, -2],
    [34, 7, -2],
    [58, 9, -2],
    [72, 10, -2],
  ],
  [
    [72, 10, -2],
    [85, 11, -2],
    [83, 28, -2],
    [70, 26, -2],
  ],
  [
    [70, 26, -2],
    [48, 23, -2],
    [24, 20, -2],
    [11, 18, -2],
  ],
  [
    [11, 18, -2],
    [0, 17, -2],
    [1, 5, 3.5],
    [12, 6, 3.2],
  ],
  [
    [12, 6, 3.2],
    [28, 7, 2],
    [47, 9, 1.6],
    [62, 10, 1.6],
  ],
  [
    [62, 10, 1.6],
    [72, 11, 1.6],
    [70, 22, 1.6],
    [61, 21, 1.6],
  ],
  [
    [61, 21, 1.6],
    [48, 20, 1.6],
    [32, 17, 1.6],
    [20, 16, 1.65],
  ],
];
const wire = bends.flatMap(([a, b, c, d]) => {
  const length = [b, c, d].reduce((total, next, i) => {
    const prev = [a, b, c][i];
    return (
      total +
      Math.hypot(next[0] - prev[0], next[1] - prev[1], next[2] - prev[2])
    );
  }, 0);
  const steps = Math.ceil(length * 4);
  return Array.from({ length: steps + 1 }, (_, i): Point => {
    const t = i / steps;
    const u = 1 - t;
    const at = (k: number) =>
      u ** 3 * a[k] + 3 * u * t * (u * b[k] + t * c[k]) + t ** 3 * d[k];
    return [at(0), at(1), at(2)];
  });
});

const scale = 2;
export const clipWidth = 88 * scale;
export const clipHeight = 32 * scale;
const radius = 1.55;
const frames = new Map<number, [ImageData, ImageData]>();

// Orthographically render a round wire swept along the 3D centreline. The two
// depth passes go on opposite sides of the actual cardstock element.
export function renderPaperclip(yaw: number): [ImageData, ImageData] {
  const cached = frames.get(yaw);
  if (cached) return cached;
  const angle = (yaw * Math.PI) / 180;
  const cos = Math.cos(angle),
    sin = Math.sin(angle);
  const back = new ImageData(clipWidth, clipHeight);
  const front = new ImageData(clipWidth, clipHeight);
  const depth = new Float32Array(clipWidth * clipHeight).fill(-Infinity);
  for (const [x, y, z] of wire) {
    // The folder supplies the in-plane foreshortening with its CSS rotation.
    const cx = x + z * Math.tan(angle);
    const cy = y;
    const layer = z < 0 ? back : front;
    if (z > 0) {
      const sx = (cx + z * 0.38) * scale,
        sy = (cy + z * 0.58) * scale;
      const spread = (radius + 0.45 + z * 0.22) * scale;
      for (let j = Math.floor(sy - spread); j <= sy + spread; j++) {
        for (
          let i = Math.max(16 * scale, Math.floor(sx - spread));
          i <= sx + spread;
          i++
        ) {
          const falloff = 1 - ((i - sx) ** 2 + (j - sy) ** 2) / spread ** 2;
          if (falloff <= 0) continue;
          const p = (j * clipWidth + i) * 4;
          if (front.data[p + 3] < 255)
            front.data[p + 3] = Math.max(front.data[p + 3], 72 * falloff);
        }
      }
    }
    for (
      let j = Math.floor((cy - radius) * scale);
      j <= (cy + radius) * scale;
      j++
    ) {
      for (
        let i = Math.floor((cx - radius / cos) * scale);
        i <= (cx + radius / cos) * scale;
        i++
      ) {
        const nx = (((i + 0.5) / scale - cx) * cos) / radius;
        const ny = ((j + 0.5) / scale - cy) / radius;
        const nz2 = 1 - nx * nx - ny * ny;
        if (nz2 <= 0) continue;
        const nz = Math.sqrt(nz2);
        const surface = z * cos - x * sin + radius * nz;
        const index = j * clipWidth + i;
        if (surface <= depth[index]) continue;
        depth[index] = surface;
        // A broad overhead softbox and a narrow side light reflected in steel.
        const reflectionY = 2 * ny * nz;
        const reflectionX = 2 * nx * nz;
        const key = Math.exp(
          -((reflectionY + 0.58 - 0.17 * reflectionX) ** 2) / 0.13,
        );
        const rim = Math.exp(-((reflectionX - 0.82) ** 2) / 0.04);
        const tone = 87 + 34 * nz + 115 * key + 39 * rim;
        const p = 4 * index;
        layer.data[p] = tone;
        layer.data[p + 1] = tone + 2;
        layer.data[p + 2] = tone + 4;
        layer.data[p + 3] = 255;
      }
    }
  }
  const result: [ImageData, ImageData] = [back, front];
  frames.set(yaw, result);
  return result;
}
