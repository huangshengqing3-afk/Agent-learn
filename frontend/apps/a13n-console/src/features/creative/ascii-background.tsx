import { useEffect, useRef } from "react";
import { createStudioPoster, type StudioPoster } from "./studio-poster";
import styles from "./home.module.css";

const trailRadius = 132;

type Point = { x: number; y: number };
export function AsciiBackground() {
  const backing = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const element = backing.current;
    const home = element?.parentElement;
    if (!element || !home) return;
    const canvas = element;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const stillFrame = document.createElement("canvas");
    let context: CanvasRenderingContext2D | null = null;
    let poster: StudioPoster;
    let width = 0;
    let height = 0;
    let pixelsPerX = 1;
    let pixelsPerY = 1;
    let target: Point | undefined;
    let cursor: Point | undefined;
    let strength = 0;
    let previous = 0;
    let frame = 0;

    function paintBase() {
      if (!context) return;
      context.clearRect(0, 0, width, height);
      context.drawImage(stillFrame, 0, 0, width, height);
    }

    function resize() {
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      if (!width || !height) return;
      context ??= canvas.getContext("2d");
      const still = stillFrame.getContext("2d");
      if (!context || !still) return;

      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = stillFrame.width = Math.round(width * ratio);
      canvas.height = stillFrame.height = Math.round(height * ratio);
      pixelsPerX = canvas.width / width;
      pixelsPerY = canvas.height / height;
      still.setTransform(pixelsPerX, 0, 0, pixelsPerY, 0, 0);
      poster = createStudioPoster(width, height);
      still.textBaseline = "top";
      still.font = poster.font;
      for (const glyph of poster.glyphs) {
        still.fillStyle = glyph.ink;
        still.fillText(glyph.char, glyph.x, glyph.y);
      }
      context.setTransform(pixelsPerX, 0, 0, pixelsPerY, 0, 0);
      context.textBaseline = "top";
      context.font = poster.font;

      paintBase();
      if (cursor && strength) schedule();
    }

    function drawTrail(point: Point) {
      if (!context) return;
      const radius = trailRadius + 20;
      const left = point.x - radius,
        top = point.y - radius;
      context.save();
      context.beginPath();
      context.rect(left, top, 2 * radius, 2 * radius);
      context.clip();
      context.clearRect(left, top, 2 * radius, 2 * radius);
      for (const glyph of poster.glyphs) {
        const dx = glyph.x - point.x;
        const dy = glyph.y - point.y;
        // Include glyphs whose ink extends into the clipped rectangle.
        if (Math.abs(dx) > radius + 20 || Math.abs(dy) > radius + 20) continue;
        const distance = Math.hypot(dx, dy);
        const influence =
          strength * Math.max(0, 1 - distance / trailRadius) ** 2;
        const shift = (influence * 32) / Math.max(18, distance);
        context.fillStyle = glyph.ink;
        context.fillText(
          glyph.char,
          glyph.x + dx * shift,
          glyph.y + dy * shift,
        );
      }
      context.restore();
    }

    function tick(now: number) {
      frame = 0;
      const elapsed = previous ? Math.min(50, now - previous) : 16;
      previous = now;
      const ease = 1 - Math.exp(-elapsed / 82);
      strength += ((target ? 1 : 0) - strength) * ease;
      if (target && cursor) {
        cursor.x += (target.x - cursor.x) * ease;
        cursor.y += (target.y - cursor.y) * ease;
      }

      paintBase();
      if (cursor && strength > 0.005) drawTrail(cursor);

      const stillMoving =
        target &&
        cursor &&
        (1 - strength > 0.005 ||
          Math.hypot(target.x - cursor.x, target.y - cursor.y) > 0.3);
      if (stillMoving || (!target && strength > 0.005)) {
        schedule();
      } else {
        previous = 0;
        if (!target) cursor = undefined;
      }
    }

    function schedule() {
      if (!frame && context && !reducedMotion.matches) {
        frame = requestAnimationFrame(tick);
      }
    }

    function move(event: PointerEvent) {
      if (event.pointerType === "touch" || reducedMotion.matches || !context)
        return;
      const bounds = canvas.getBoundingClientRect();
      target = {
        x: event.clientX - bounds.left,
        y: event.clientY - bounds.top,
      };
      cursor ??= { ...target };
      schedule();
    }

    function leave() {
      target = undefined;
      if (cursor) schedule();
    }

    function motionChanged() {
      cancelAnimationFrame(frame);
      frame = 0;
      previous = 0;
      strength = 0;
      target = undefined;
      cursor = undefined;
      paintBase();
    }

    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();
    home.addEventListener("pointermove", move, { passive: true });
    home.addEventListener("pointerleave", leave);
    home.addEventListener("pointercancel", leave);
    reducedMotion.addEventListener("change", motionChanged);
    return () => {
      observer.disconnect();
      home.removeEventListener("pointermove", move);
      home.removeEventListener("pointerleave", leave);
      home.removeEventListener("pointercancel", leave);
      reducedMotion.removeEventListener("change", motionChanged);
      cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <canvas
      ref={backing}
      className={styles.asciiBackground}
      aria-hidden="true"
    />
  );
}
