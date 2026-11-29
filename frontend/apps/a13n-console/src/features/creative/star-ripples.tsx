import { useEffect, useRef } from "react";
import styles from "./home.module.css";

export const dustFontSize = 7.5;
export const dustRowHeight = 6;
const lifetime = 2450;
const halfWidth = 12;
const lag = 32;

type Point = { x: number; y: number };
type Pulse = Point & { start: number };

export function StarRipples({ rows }: { rows: string[] }) {
  const backing = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = backing.current;
    const layer = canvas?.parentElement;
    const home = layer?.parentElement;
    if (!canvas || !layer || !home) return;
    const width = layer.clientWidth,
      height = layer.clientHeight;
    if (!width || !height) return;

    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let ctx: CanvasRenderingContext2D | null = null;
    let texture: HTMLCanvasElement | undefined;
    let pulses: Pulse[] = [];
    let frame = 0;

    function prepare() {
      if (texture) return true;
      if (!canvas) return false;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      ctx = canvas.getContext("2d");
      const ink = document.createElement("canvas");
      const brush = ink.getContext("2d");
      if (!ctx || !brush) return false;
      canvas.width = ink.width = Math.ceil(width * ratio);
      canvas.height = ink.height = Math.ceil(height * ratio);
      brush.scale(ratio, ratio);
      ctx.scale(ratio, ratio);
      // The mask lights only the exact glyphs used in the underlying ASCII field.
      brush.font = `${dustFontSize}px "Courier New",monospace`;
      brush.textBaseline = "middle";
      const ramp = brush.createLinearGradient(0, 0, width, height * 0.15);
      const stops = Math.max(2, Math.ceil(width / 140));
      for (let i = 0; i <= stops; i++)
        ramp.addColorStop(i / stops, i % 2 === 0 ? "#3866f0" : "#ec509b");
      brush.fillStyle = ramp;
      rows.forEach((line, row) =>
        brush.fillText(line, 0, (row + 0.5) * dustRowHeight),
      );
      texture = ink;
      return true;
    }

    function clear() {
      cancelAnimationFrame(frame);
      frame = 0;
      pulses = [];
      ctx?.clearRect(0, 0, width, height);
    }

    function tick(now: number) {
      frame = 0;
      if (!ctx || !texture) return;
      pulses = pulses.filter((p) => now - p.start < lifetime);
      if (!pulses.length) {
        clear();
        return;
      }
      ctx.clearRect(0, 0, width, height);
      for (const pulse of pulses) {
        const age = Math.max(0, now - pulse.start);
        const fade = (1 - age / lifetime) ** 1.12;
        for (let i = 0; i < 3; i++) {
          const radius = age * 0.099 - i * lag;
          if (radius <= 0) continue;
          const opacity = fade * (1 - i * 0.13);
          const inner = Math.max(0, radius - halfWidth),
            outer = radius + halfWidth;
          const light = ctx.createRadialGradient(
            pulse.x,
            pulse.y,
            inner,
            pulse.x,
            pulse.y,
            outer,
          );
          light.addColorStop(0, "transparent");
          light.addColorStop(
            (radius - inner) / (outer - inner),
            `rgba(0,0,0,${opacity})`,
          );
          light.addColorStop(1, "transparent");
          ctx.strokeStyle = light;
          ctx.lineWidth = outer - inner;
          ctx.beginPath();
          ctx.arc(pulse.x, pulse.y, (inner + outer) / 2, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      ctx.globalCompositeOperation = "source-in";
      ctx.drawImage(texture, 0, 0, width, height);
      ctx.globalCompositeOperation = "source-over";
      frame = requestAnimationFrame(tick);
    }

    function move(event: PointerEvent) {
      if (!layer || motion.matches || event.pointerType === "touch") return;
      if (
        event.target instanceof Element &&
        event.target.closest("button,textarea,input,select,[role=dialog]")
      )
        return;
      const bounds = layer.getBoundingClientRect();
      const x = event.clientX - bounds.left,
        y = event.clientY - bounds.top,
        start = performance.now();
      const last = pulses.at(-1);
      if (
        last &&
        (start - last.start < 230 || Math.hypot(x - last.x, y - last.y) < 44)
      )
        return;
      if (!prepare()) return;
      pulses.push({ x, y, start });
      if (!frame) frame = requestAnimationFrame(tick);
    }
    home.addEventListener("pointermove", move, { passive: true });
    motion.addEventListener("change", clear);
    return () => {
      home.removeEventListener("pointermove", move);
      motion.removeEventListener("change", clear);
      clear();
    };
  }, [rows]);
  return <canvas className={styles.rippleInk} ref={backing} />;
}
