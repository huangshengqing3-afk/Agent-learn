import type { Rect, Viewport } from "@xyflow/react";

// Keep the last handled picture in view when reopening a board in a smaller pane.
export function revealPicture(
  viewport: Viewport,
  picture: Rect,
  pane: { width: number; height: number },
): Viewport {
  const gap = 8;
  if (
    pane.width <= 2 * gap ||
    pane.height <= 2 * gap ||
    !picture.width ||
    !picture.height
  )
    return viewport;
  const zoom = Math.min(
    viewport.zoom,
    Math.max(
      0.15,
      Math.min(
        (pane.width - 2 * gap) / picture.width,
        (pane.height - 2 * gap) / picture.height,
      ),
    ),
  );
  function offset(pan: number, position: number, size: number, extent: number) {
    const start = position * viewport.zoom + pan;
    const end = extent - gap - size * zoom;
    return Math.max(gap, Math.min(start, end)) - position * zoom;
  }
  return {
    x: offset(viewport.x, picture.x, picture.width, pane.width),
    y: offset(viewport.y, picture.y, picture.height, pane.height),
    zoom,
  };
}
