import { expect, it } from "vitest";
import type { CanvasNode } from "./canvas-model";
import { alignDrag } from "./canvas-alignment";

function note(id: string, x: number, y: number): CanvasNode {
  return {
    id,
    type: "card",
    position: { x, y },
    measured: { width: 60, height: 40 },
    data: { kind: "note", text: "" },
  };
}
const move = (id: string, x: number, y: number) => ({
  id,
  type: "position" as const,
  position: { x, y },
  dragging: true,
});

it("snaps in screen pixels and releases when the pointer moves beyond tolerance", () => {
  const nodes = [note("a", 0, 0), note("b", 200, 100)];
  const changes = [move("a", 190, 43)];
  expect(alignDrag(changes, nodes, 0.5).changes[0]).toMatchObject({
    position: { x: 200, y: 43 },
  });
  expect(alignDrag(changes, nodes, 1)).toEqual({ changes, guides: [] });
});

it("aligns the moving selection as a single rectangle and ignores its members as targets", () => {
  const nodes = [note("a", 0, 0), note("b", 100, 0), note("c", 220, 100)];
  const changes = [move("a", 64, 98), move("b", 164, 98)];
  const result = alignDrag(changes, nodes, 1);
  expect(result.changes).toMatchObject([
    { position: { x: 60, y: 100 } },
    { position: { x: 160, y: 100 } },
  ]);
  expect(result.guides.map((g) => g.axis)).toEqual(["x", "y"]);
  expect(alignDrag(changes, nodes.slice(0, 2), 1)).toEqual({
    changes,
    guides: [],
  });
});

it("ignores offscreen alignment targets but keeps partially visible cards", () => {
  const nodes = [
    note("a", 0, 0),
    note("distant", 102, 9000),
    note("visible", 105, -20),
  ];
  const changes = [move("a", 101, 60)];
  const visible = { x: 0, y: 0, width: 500, height: 400 };
  expect(alignDrag(changes, nodes, 1, visible).changes[0]).toMatchObject({
    position: { x: 105, y: 60 },
  });
});
