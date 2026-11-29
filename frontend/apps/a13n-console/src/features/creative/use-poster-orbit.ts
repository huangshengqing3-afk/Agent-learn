import { useCallback, useEffect, useRef, useState } from "react";

export function usePosterOrbit(initialIndex = 0) {
  const belt = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState(initialIndex);
  const [settledPhase, setSettledPhase] = useState<number | null>(null);
  const snapping = useRef(false);
  const lastStop = useRef(initialIndex);
  const position = useRef(initialIndex);
  const target = useRef(initialIndex);
  const frame = useRef(0);
  const wheelTimer = useRef(0);

  const glide = useCallback((next: number, snap = false) => {
    snapping.current = snap;
    function finish() {
      if (snapping.current && lastStop.current !== target.current) {
        lastStop.current = target.current;
        setSettledPhase(target.current);
      }
    }
    target.current = next;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      cancelAnimationFrame(frame.current);
      frame.current = 0;
      position.current = next;
      setPhase(next);
      finish();
      return;
    }
    if (frame.current) return;
    let last: number | undefined;
    function tick(now: number) {
      const elapsed = last === undefined ? 16 : Math.max(0, now - last);
      const remaining = target.current - position.current;
      const done = Math.abs(remaining) < 0.001;
      position.current = done
        ? target.current
        : position.current + remaining * (1 - Math.exp(-elapsed / 70));
      last = now;
      setPhase(position.current);
      if (done) finish();
      frame.current = done ? 0 : requestAnimationFrame(tick);
    }
    frame.current = requestAnimationFrame(tick);
  }, []);

  const step = useCallback(
    (direction: number) => {
      window.clearTimeout(wheelTimer.current);
      wheelTimer.current = 0;
      const next = Math.round(target.current) + direction;
      glide(next, true);
      return next;
    },
    [glide],
  );

  useEffect(() => {
    const element = belt.current;
    if (!element) return;
    let drag: { id: number; x: number; y: number; origin: number } | undefined;
    let moved = false;
    let wheelOrigin = 0;
    const stride = () =>
      Math.max(84, Math.min(180, element.clientWidth * 0.24));
    function settle(origin: number) {
      const distance = target.current - origin;
      let nearest = Math.round(target.current);
      if (nearest === Math.round(origin) && Math.abs(distance) > 0.18) {
        nearest += Math.sign(distance);
      }
      glide(nearest, true);
    }
    function down(e: PointerEvent) {
      if (!e.isPrimary || e.button !== 0 || drag) return;
      clearTimeout(wheelTimer.current);
      wheelTimer.current = 0;
      moved = false;
      drag = {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        origin: position.current,
      };
    }
    function move(e: PointerEvent) {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = drag.x - e.clientX;
      if (!moved) {
        if (Math.abs(dx) < 6 || Math.abs(dx) < Math.abs(e.clientY - drag.y))
          return;
        moved = true;
        element!.setPointerCapture(e.pointerId);
        element!.dataset.dragging = "true";
      }
      glide(drag.origin + dx / stride());
    }
    function end(e: PointerEvent) {
      if (!drag || drag.id !== e.pointerId) return;
      if (moved) settle(drag.origin);
      drag = undefined;
      delete element!.dataset.dragging;
    }
    function click(e: MouseEvent) {
      if (moved && e.detail > 0) {
        e.preventDefault();
        e.stopPropagation();
        moved = false;
      }
    }
    function wheel(e: WheelEvent) {
      if (e.ctrlKey || drag || !e.cancelable) return;
      const horizontal = Math.abs(e.deltaX) > Math.abs(e.deltaY);
      const raw = horizontal ? e.deltaX : e.deltaY;
      if (!raw) return;
      e.preventDefault();
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? stride() : 1;
      if (!wheelTimer.current) wheelOrigin = Math.round(target.current);
      glide(
        target.current + Math.max(-1, Math.min(1, (raw * unit) / stride())),
      );
      clearTimeout(wheelTimer.current);
      wheelTimer.current = window.setTimeout(() => {
        settle(wheelOrigin);
        wheelTimer.current = 0;
      }, 150);
    }
    element.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
    element.addEventListener("click", click, true);
    element.addEventListener("wheel", wheel, { passive: false });
    return () => {
      element.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      element.removeEventListener("click", click, true);
      element.removeEventListener("wheel", wheel);
      window.clearTimeout(wheelTimer.current);
      cancelAnimationFrame(frame.current);
    };
  }, [glide]);
  function turnTo(index: number, count: number) {
    const current = Math.round(target.current);
    const from = ((current % count) + count) % count;
    let delta = index - from;
    if (Math.abs(delta) > count / 2) delta -= Math.sign(delta) * count;
    step(delta);
  }
  return { belt, phase, settledPhase, step, turnTo };
}
