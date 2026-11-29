// Each cable enters at the silhouette of the sphere. The first visible arc
// starts along the same tangent as the last section of the free cable.
const axes = [
  [172, 62],
  [-137, 48],
  [-48, 64],
  [8, 51],
  [48, 58],
  [142, 70],
  [-18, 61],
  [-154, 55],
  [36, 71],
  [158, 47],
];
const radians = Math.PI / 180;

export const windings = axes.map(([entryAngle, tilt], index) => {
  const angle = entryAngle * radians;
  const ux = Math.cos(angle),
    uy = Math.sin(angle);
  const cosTilt = Math.cos(tilt * radians),
    sinTilt = Math.sin(tilt * radians);
  const radius = 15.4 + 0.24 * index;
  const turns = 3.15;
  const samples = 240;
  function point(t: number) {
    const longitude = t * turns * 2 * Math.PI;
    // A little pitch separates neighbouring turns into parallel ridges.
    const latitude = t * 0.73;
    const radial = Math.cos(latitude) * Math.cos(longitude);
    const around = Math.cos(latitude) * Math.sin(longitude);
    const pitch = Math.sin(latitude);
    const across = around * cosTilt - pitch * sinTilt;
    return {
      x: radius * (ux * radial - uy * across),
      y: radius * (uy * radial + ux * across),
      z: radius * (around * sinTilt + pitch * cosTilt),
    };
  }
  const entry = point(0);
  const tangent = { x: -uy, y: ux };
  const arcs: string[] = [];
  let path = "";
  const xy = (p: { x: number; y: number }) =>
    p.x.toFixed(2) + " " + p.y.toFixed(2);
  let previous = entry;
  for (let step = 0; step <= samples; step++) {
    const p = point(step / samples);
    // Interpolate the horizon so a strand ends exactly where it turns behind
    // the ball. The hidden half never receives a highlight or a signal.
    if (p.z >= 0 !== previous.z >= 0) {
      const f = previous.z / (previous.z - p.z);
      const horizon = xy({
        x: previous.x + f * (p.x - previous.x),
        y: previous.y + f * (p.y - previous.y),
      });
      if (p.z < 0) {
        arcs.push(path + " L" + horizon);
        path = "";
      } else path = "M" + horizon;
    }
    if (p.z >= 0) path += (path ? " L" : "M") + xy(p);
    previous = p;
  }
  if (path) arcs.push(path);
  return { entry, tangent, radius, arcs };
});
