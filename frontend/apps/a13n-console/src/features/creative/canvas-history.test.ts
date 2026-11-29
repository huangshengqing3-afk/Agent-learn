import { expect, it } from "vitest";
import { canvasHistory, type History } from "./canvas-history";
import {
  createCanvas,
  insertCanvasMedia,
  type CanvasNode,
} from "./canvas-model";

it("undoes a whole drag while keeping new results and the latest viewport", () => {
  const doc = createCanvas("test");
  let state: History = { doc, past: [], future: [] };
  for (const x of [40, 60, 90]) {
    state = canvasHistory(state, {
      type: "update",
      record: "drag-1",
      update: (d) => ({
        ...d!,
        nodes: d!.nodes.map((n) =>
          n.id === "brief" ? { ...n, position: { x, y: 108 } } : n,
        ),
      }),
    });
  }
  const result: CanvasNode = {
    id: "result",
    type: "card",
    position: { x: 500, y: 100 },
    data: { kind: "text", text: "result" },
  };
  const viewport = { x: 110, y: -40, zoom: 1.3 };
  state = canvasHistory(state, {
    type: "update",
    update: (d) => ({ ...d!, viewport, nodes: [...d!.nodes, result] }),
  });
  state = canvasHistory(state, { type: "undo" });
  expect(state.doc!.nodes).toEqual([...doc.nodes, result]);
  expect(state.doc!.viewport).toEqual(viewport);
  state = canvasHistory(state, { type: "redo" });
  expect(state.doc!.nodes.find((n) => n.id === "brief")!.position.x).toBe(90);
  expect(state.doc!.nodes.at(-1)).toBe(result);
});

it("fills a media slot at its latest position and ignores an upload finishing after deletion", () => {
  const slot: CanvasNode = {
    id: "slot",
    type: "card",
    position: { x: 75, y: 30 },
    data: { kind: "media", medium: "audio", text: "" },
  };
  const loaded = {
    ...slot,
    position: { x: 0, y: 0 },
    width: 320,
    data: { ...slot.data, asset: { id: "audio" } },
  } as CanvasNode;
  expect(insertCanvasMedia([slot], loaded, true)[0]).toMatchObject({
    position: slot.position,
    data: { asset: { id: "audio" } },
  });
  expect(insertCanvasMedia([], loaded, true)).toEqual([]);
});
