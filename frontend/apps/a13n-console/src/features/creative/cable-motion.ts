// A short projected chain with pinned plugs. Rest lengths follow the projected
// span, so turning a wire away from the camera doesn't pull its socket loose.
export type CablePoint = { x: number; y: number };
type Particle = CablePoint & { previousX: number; previousY: number };

export class CableMotion {
  points: Particle[];
  private rest: CablePoint[];
  private lengths: number[] = [];

  constructor(rest: CablePoint[]) {
    this.rest = rest;
    this.points = rest.map(({ x, y }) => ({
      x,
      y,
      previousX: x,
      previousY: y,
    }));
    this.follow(rest);
  }

  follow(rest: CablePoint[]) {
    const last = rest.length - 1;
    rest.forEach((target, i) => {
      const p = this.points[i];
      const dx = target.x - this.rest[i].x,
        dy = target.y - this.rest[i].y;
      // Carry part of the bend with the plug. The free span keeps its inertia.
      const carry = i <= 1 || i === last ? 1 : 0.48;
      p.x += dx * carry;
      p.y += dy * carry;
      p.previousX += dx * carry;
      p.previousY += dy * carry;
      if (i <= 1 || i === last)
        Object.assign(p, target, { previousX: target.x, previousY: target.y });
      if (i > 0)
        this.lengths[i] = Math.hypot(
          target.x - rest[i - 1].x,
          target.y - rest[i - 1].y,
        );
    });
    this.rest = rest;
  }

  // Fixed 120 Hz Verlet steps, with damping and the jacket's bending memory.
  step() {
    const last = this.points.length - 1;
    for (let i = 2; i < last; i++) {
      const p = this.points[i],
        r = this.rest[i];
      const vx = (p.x - p.previousX) * 0.945,
        vy = (p.y - p.previousY) * 0.945;
      p.previousX = p.x;
      p.previousY = p.y;
      p.x += vx + (r.x - p.x) * 0.009;
      p.y += vy + (r.y - p.y) * 0.009;
    }
    for (let pass = 0; pass < 3; pass++) {
      for (let i = 2; i <= last; i++) {
        const a = this.points[i - 1],
          b = this.points[i];
        const dx = b.x - a.x,
          dy = b.y - a.y,
          length = Math.hypot(dx, dy);
        if (length < 0.0001) continue;
        const correction = ((length - this.lengths[i]) / length) * 0.82;
        const left = i === 2 ? 0 : i === last ? 1 : 0.5;
        a.x += dx * correction * left;
        a.y += dy * correction * left;
        b.x -= dx * correction * (1 - left);
        b.y -= dy * correction * (1 - left);
      }
    }
  }
  isSettled() {
    return this.points.every(
      (p, i) =>
        Math.hypot(p.x - this.rest[i].x, p.y - this.rest[i].y) < 0.12 &&
        Math.hypot(p.x - p.previousX, p.y - p.previousY) < 0.025,
    );
  }
}
