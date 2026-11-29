import { memo, useId, useRef, useLayoutEffect } from "react";
import { knotBounds, projectLayout } from "./project-scene";
import type { StudioProject } from "./studio-projects";
import styles from "./home.module.css";
import { CableMotion, type CablePoint as Point } from "./cable-motion";
import { windings } from "./cable-windings";

type Card = ReturnType<typeof projectLayout>[number];

// Resting bends left by coiling the cords. Offsets are in scene-height units;
// the interpolation fraction can double back to leave a loose service loop.
const bends = [
  [
    [0.14, -0.12, 0.1],
    [0.48, -0.14, 0.13],
    [0.57, -0.06, 0.1],
    [0.48, -0.09, 0.05],
    [0.78, -0.05, 0.015],
  ],
  [
    [0.08, 0.02, 0.16],
    [0.42, 0.13, 0.22],
    [0.81, 0.05, 0.035],
    [0.73, -0.02, 0.07],
    [0.91, -0.02, 0.055],
  ],
  [
    [0.15, -0.045, 0.07],
    [0.42, 0.055, 0.11],
    [0.62, 0.11, 0.19],
    [0.77, 0.02, 0.2],
    [0.93, 0.035, 0.04],
  ],
  [
    [0.17, 0.09, 0.11],
    [0.46, 0.2, 0.2],
    [0.61, 0.12, 0.24],
    [0.55, 0.095, 0.17],
    [0.85, 0.035, 0.04],
  ],
  [
    [0.14, -0.025, 0.16],
    [0.58, -0.1, 0.09],
    [0.52, -0.14, 0.055],
    [0.65, -0.12, 0.11],
    [0.88, -0.03, 0.07],
  ],
  [
    [0.12, -0.015, 0.09],
    [0.37, -0.06, 0.25],
    [0.67, 0.08, 0.15],
    [0.78, 0.045, 0.055],
    [0.94, 0.02, 0.045],
  ],
];

function guides(card: Card, i: number, width: number, height: number): Point[] {
  const { x, y, socketX, socketY } = card;
  const reach = Math.min(
    height * 0.65,
    width * 0.44,
    12 + Math.hypot(x - socketX, y - socketY) * 0.56,
  );
  return [
    { x, y },
    { x, y: y + Math.min(8, reach * 0.11) },
    ...bends[i % bends.length].map(([t, dx, dy]) => ({
      x: x + (socketX - x) * t + dx * reach,
      y: y + (socketY - y) * t + (dy + 0.19 * Math.sin(Math.PI * t)) * reach,
    })),
    { x: socketX, y: socketY },
  ];
}

function spline(points: Point[], tangent: Point, lead: number) {
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length; i++) {
    const start = points[i - 1],
      end = points[i];
    const before = points[Math.max(0, i - 2)],
      after = points[Math.min(points.length - 1, i + 1)];
    const last = i === points.length - 1;
    const cx = last
      ? end.x - tangent.x * lead
      : end.x - (after.x - start.x) / 6;
    const cy = last
      ? end.y - tangent.y * lead
      : end.y - (after.y - start.y) / 6;
    d += ` C ${start.x + (end.x - before.x) / 6} ${start.y + (end.y - before.y) / 6}, ${cx} ${cy}, ${end.x} ${end.y}`;
  }
  return d;
}

export const ProjectCables = memo(function ProjectCables({
  cards,
  width,
  height,
  active,
  pulse,
  projects,
  createIndex,
  connecting,
}: {
  cards: Card[];
  width: number;
  height: number;
  active: number | null;
  pulse: { index: number; stop: number } | null;
  projects: StudioProject[];
  createIndex: number;
  connecting: boolean;
}) {
  const cableId = useId();
  const knot = knotBounds(width, height);
  const knotTransform = `translate(${knot.x} ${knot.y}) scale(${knot.scale})`;
  const pathRefs = useRef<(SVGPathElement | null)[]>([]);
  const motion = useRef<CableMotion[]>([]);
  const size = useRef("");
  const clock = useRef(0);
  const svg = useRef<SVGSVGElement>(null);
  const wake = useRef<(() => void) | null>(null);
  useLayoutEffect(() => {
    const layer = svg.current;
    const scene = layer?.parentElement;
    if (!scene || !layer) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    function brush(event: PointerEvent) {
      if (
        event.buttons ||
        event.pointerType === "touch" ||
        reduced.matches ||
        (!event.movementX && !event.movementY) ||
        (event.target instanceof Element && event.target.closest("button"))
      )
        return;
      const bounds = layer!.getBoundingClientRect();
      const x = event.clientX - bounds.left,
        y = event.clientY - bounds.top;
      let nearest = 10;
      let hit: (Point & { previousX: number; previousY: number }) | undefined;
      for (const wire of motion.current) {
        for (let i = 2; i < wire.points.length - 1; i++) {
          const a = wire.points[i - 1],
            b = wire.points[i];
          const dx = b.x - a.x,
            dy = b.y - a.y;
          const t = Math.max(
            0,
            Math.min(
              1,
              ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1),
            ),
          );
          const distance = Math.hypot(x - a.x - t * dx, y - a.y - t * dy);
          if (distance < nearest) {
            nearest = distance;
            hit = t < 0.5 && i > 2 ? a : b;
          }
        }
      }
      if (!hit) return;
      const kick = (1 - nearest / 10) * 0.22;
      hit.previousX =
        hit.x -
        Math.max(
          -2.4,
          Math.min(2.4, hit.x - hit.previousX + event.movementX * kick),
        );
      hit.previousY =
        hit.y -
        Math.max(
          -2.4,
          Math.min(2.4, hit.y - hit.previousY + event.movementY * kick),
        );
      wake.current?.();
    }
    scene.addEventListener("pointermove", brush, { passive: true });
    return () => scene.removeEventListener("pointermove", brush);
  }, []);
  useLayoutEffect(() => {
    const targets = cards.map((card, i) => guides(card, i, width, height));
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const nextSize = width + ":" + height;
    const reset =
      reduced.matches ||
      size.current !== nextSize ||
      motion.current.length !== cards.length;
    size.current = nextSize;
    if (reset) motion.current = targets.map((line) => new CableMotion(line));
    else motion.current.forEach((wire, i) => wire.follow(targets[i]));

    let frame = 0;
    function paint(now: number) {
      // Carry the fractional step across React's orbit frames and the coast
      // after release. Do not try to catch up after the tab has been idle.
      const elapsed = Math.max(0, Math.min(50, now - clock.current));
      const steps = Math.floor((elapsed * 120) / 1000);
      clock.current = now - (elapsed - (steps * 1000) / 120);
      let moving = false;
      motion.current.forEach((wire, i) => {
        for (let n = 0; n < steps && !reduced.matches; n++) wire.step();
        const settled = reduced.matches || wire.isSettled();
        const points = settled ? targets[i] : wire.points;
        pathRefs.current[i]?.setAttribute(
          "d",
          spline(points, windings[i].tangent, 20 * knot.scale),
        );
        moving ||= !settled;
      });
      frame = moving ? requestAnimationFrame(paint) : 0;
    }
    paint(performance.now());
    wake.current = () => {
      if (!frame) {
        clock.current = performance.now();
        frame = requestAnimationFrame(paint);
      }
    };
    return () => {
      cancelAnimationFrame(frame);
      wake.current = null;
    };
  }, [cards, width, height, knot.scale]);
  const backToFront = cards
    .map((_, i) => i)
    .sort((a, b) => cards[a].depth - cards[b].depth);
  return (
    <svg ref={svg} className={styles.wires} aria-hidden="true">
      {backToFront.map((i) => {
        const card = cards[i];
        const { x, y, color, depth } = card;
        return (
          <g
            key={i}
            opacity={i === createIndex && !connecting ? 0 : 0.64 + 0.26 * depth}
            data-cable={i}
          >
            <defs>
              <path
                id={`${cableId}-${i}`}
                pathLength="100"
                ref={(path) => {
                  pathRefs.current[i] = path;
                }}
              />
            </defs>
            <g
              fill="none"
              strokeLinecap="round"
              data-growing-cable={
                i === createIndex && connecting ? "" : undefined
              }
              className={styles.cableJacket}
              data-active={active === i}
            >
              <use
                href={`#${cableId}-${i}`}
                stroke={color}
                strokeWidth={2.15 + 0.45 * depth}
              />
              <use
                href={`#${cableId}-${i}`}
                stroke="#fff"
                strokeOpacity="0.46"
                strokeWidth="0.6"
                transform="translate(0 -0.35)"
              />
            </g>
            <rect
              className={
                i === createIndex && connecting ? styles.newPlug : undefined
              }
              x={x - 2}
              y={y - 1.5}
              width="4"
              height="5"
              rx="1"
              fill={color}
            />
          </g>
        );
      })}
      {cards.map(({ x, y }, i) => {
        if (!pulse || pulse.index !== i || i === createIndex) return null;
        const wire = `#${cableId}-${i}`;
        return (
          <g
            key={pulse.stop}
            color={projects[i].signalColor}
            className={styles.cablePulse}
          >
            <circle
              cx={x}
              cy={y}
              r="1.7"
              fill="currentColor"
              className={styles.plugFlash}
            />
            <g fill="none" strokeLinecap="round">
              <use
                href={wire}
                stroke="currentColor"
                strokeWidth="3.2"
                strokeOpacity=".20"
                className={styles.chargeTail}
              />
              <use
                href={wire}
                stroke="currentColor"
                strokeWidth="1.8"
                className={styles.chargeTail}
              />
              <use
                href={wire}
                stroke="#fff"
                strokeWidth=".75"
                className={styles.chargeTip}
              />
            </g>
          </g>
        );
      })}
      {cards.length > 0 && (
        <g transform={knotTransform}>
          <defs>
            <radialGradient id={`${cableId}-core`} cx="35%" cy="25%" r="78%">
              <stop stopColor="#ece8df" />
              <stop offset=".65" stopColor="#d6d3c9" />
              <stop offset="1" stopColor="#bcb9b0" />
            </radialGradient>
            <radialGradient
              id={`${cableId}-sheen`}
              gradientUnits="userSpaceOnUse"
              cx="-6"
              cy="-9"
              r="28"
            >
              <stop stopColor="#ffffff" stopOpacity=".78" />
              <stop offset=".57" stopColor="#fffaf0" stopOpacity=".36" />
              <stop offset="1" stopColor="#e1e1da" stopOpacity=".08" />
            </radialGradient>
          </defs>
          <circle r="14.8" fill={`url(#${cableId}-core)`} />
          {cards.map(({ color }, i) => (
            <Winding
              key={i}
              index={i}
              color={color}
              cableId={cableId}
              signalColor={projects[i].signalColor}
              stop={
                pulse?.index === i && i !== createIndex ? pulse.stop : undefined
              }
            />
          ))}
        </g>
      )}
    </svg>
  );
});

const Winding = memo(function Winding({
  index,
  color,
  cableId,
  signalColor,
  stop,
}: {
  index: number;
  color: string;
  cableId: string;
  signalColor: string;
  stop?: number;
}) {
  return (
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      {windings[index].arcs.map((arc, j) => (
        <g key={j}>
          <path
            d={arc}
            stroke={`color-mix(in srgb, ${color} 80%, white)`}
            strokeWidth="2.7"
          />
          <path
            d={arc}
            stroke={`color-mix(in srgb, ${color} 58%, white)`}
            strokeWidth="2.05"
          />
          <path
            d={arc}
            stroke={`url(#${cableId}-sheen)`}
            strokeWidth=".7"
            transform="translate(-.18 -.42)"
          />
          {j === 0 && stop !== undefined && (
            <g key={stop} className={styles.cablePulse}>
              <path
                d={arc}
                pathLength="100"
                stroke={signalColor}
                strokeWidth="1.4"
                className={styles.neuralTrace}
              />
            </g>
          )}
        </g>
      ))}
    </g>
  );
});
