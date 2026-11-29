import type { NodeChange, NodePositionChange, Rect } from "@xyflow/react";
import type { CanvasNode } from "./canvas-model";

type Guide = { axis: "x" | "y"; at: number; start: number; end: number };

function nearest(
  axis: "x" | "y",
  moving: Rect,
  targets: Rect[],
  tolerance: number,
) {
  const size = axis === "x" ? "width" : "height";
  const cross = axis === "x" ? "y" : "x";
  const span = axis === "x" ? "height" : "width";
  let best: { offset: number; guide: Guide } | undefined;
  for (const target of targets) {
    // Match like edges, centers, and adjoining edges.
    for (const [from, to] of [
      [0, 0],
      [1, 1],
      [0.5, 0.5],
      [0, 1],
      [1, 0],
    ]) {
      const at = target[axis] + target[size] * to;
      const offset = at - (moving[axis] + moving[size] * from);
      if (
        Math.abs(offset) > tolerance ||
        (best && Math.abs(offset) >= Math.abs(best.offset))
      )
        continue;
      best = {
        offset,
        guide: {
          axis,
          at,
          start: Math.min(moving[cross], target[cross]),
          end: Math.max(
            moving[cross] + moving[span],
            target[cross] + target[span],
          ),
        },
      };
    }
  }
  return best;
}

// Resolve each drag sample from the pointer position. The same offset moves every
// selected node, so snapping a group never changes the spacing of its members.
export function alignDrag(
  changes: NodeChange<CanvasNode>[],
  nodes: CanvasNode[],
  zoom: number,
  visible?: Rect,
) {
  const moves = new Map<string, NodePositionChange>();
  for (const change of changes) {
    if (change.type === "position" && change.position)
      moves.set(change.id, change);
  }
  const moving: Rect[] = [],
    targets: Rect[] = [];
  for (const node of nodes) {
    const width = node.width ?? node.measured?.width,
      height = node.height ?? node.measured?.height;
    if (node.hidden || !width || !height) continue;
    const move = moves.get(node.id);
    if (
      !move &&
      visible &&
      (node.position.x + width < visible.x ||
        node.position.x > visible.x + visible.width ||
        node.position.y + height < visible.y ||
        node.position.y > visible.y + visible.height)
    )
      continue;
    (move ? moving : targets).push({
      ...(move?.position ?? node.position),
      width,
      height,
    });
  }
  const guides: Guide[] = [];
  if (!moving.length) return { changes, guides };
  const x = Math.min(...moving.map((r) => r.x)),
    y = Math.min(...moving.map((r) => r.y));
  const bounds = {
    x,
    y,
    width: Math.max(...moving.map((r) => r.x + r.width)) - x,
    height: Math.max(...moving.map((r) => r.y + r.height)) - y,
  };
  const threshold = Math.max(6 / zoom, 4);
  const horizontal = nearest("x", bounds, targets, threshold);
  const vertical = nearest("y", bounds, targets, threshold);
  if (horizontal) guides.push(horizontal.guide);
  if (vertical) guides.push(vertical.guide);
  return {
    guides,
    changes: changes.map((change) =>
      change.type === "position" && change.position
        ? {
            ...change,
            position: {
              x: change.position.x + (horizontal?.offset ?? 0),
              y: change.position.y + (vertical?.offset ?? 0),
            },
          }
        : change,
    ),
  };
}
