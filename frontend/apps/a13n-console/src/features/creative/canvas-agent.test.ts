import { expect, it } from "vitest";
import {
  applyCanvasActions,
  applyNodeReply,
  canvasReply,
  generationType,
  upgradeCanvas,
} from "./canvas-agent";
import { createCanvas, type CanvasNode } from "./canvas-model";
import type { Asset } from "./asset-media";
const node = (
  id: string,
  kind: CanvasNode["data"]["kind"],
  text = "",
): CanvasNode => ({
  id,
  type: "card",
  position: { x: 0, y: 0 },
  data: { kind, text },
});
it("starts blank and preserves old annotations without their wires", () => {
  const board = createCanvas("");
  expect(board.nodes).toEqual([]);
  board.nodes = [
    node("brief", "brief", "story"),
    node("note", "note", "Client feedback"),
    node("agent", "agent"),
    node("comment", "comment", "Paint it red"),
  ];
  board.edges = [
    { id: "notes", source: "brief", target: "note" },
    { id: "other", source: "comment", target: "brief" },
    { id: "generation", source: "brief", target: "agent" },
  ];
  const next = upgradeCanvas(board);
  expect(next.nodes.map((n) => n.data.text)).toEqual([
    "story",
    "Client feedback",
    "Paint it red",
  ]);
  expect(next.edges).toEqual([]);
  expect(upgradeCanvas(next)).toEqual(next);
});
it("applies a canvas instruction across nodes without wiring comments or changing unrelated cards", () => {
  const board = createCanvas("");
  board.nodes = [node("n", "comment", "keep me")];
  const { actions, reply } = canvasReply(
    JSON.stringify({
      reply: "Ready",
      actions: [
        { op: "add", id: "a", type: "text", text: "Script" },
        { op: "add", id: "b", type: "video", text: "Opening shot" },
        { op: "connect", source: "a", target: "b" },
        { op: "connect", source: "n", target: "b" },
        { op: "write", id: "n", text: "overwrite" },
        { op: "add", id: "bad", type: "unknown", text: "bad" },
      ],
    }),
  );
  const next = applyCanvasActions(board, actions!, "r");
  expect(reply).toBe("Ready");
  expect(next.nodes.map(generationType)).toEqual([undefined, "text", "video"]);
  expect(next.edges.map((e) => [e.source, e.target])).toEqual([
    ["r-node-0", "r-node-1"],
  ]);
  expect(next.nodes[0]).toBe(board.nodes[0]);
});
it("writes the finished media only into the originating generator and keeps it editable", () => {
  const board = createCanvas("");
  board.nodes = [
    {
      ...node("slot", "media"),
      data: { kind: "media", medium: "audio", text: "" },
    },
    node("sibling", "text", "untouched"),
    node("upload", "media"),
  ];
  const asset = {
    id: "audio1",
    name: "voice.wav",
    content_type: "audio/wav",
  } as Asset;
  const result = applyNodeReply(board, "slot", "Voice", asset);
  expect(result.nodes[0].data.asset).toBe(asset);
  expect(generationType(result.nodes[0])).toBe("audio");
  expect(generationType(result.nodes[2])).toBeUndefined();
  expect(result.nodes[1]).toBe(board.nodes[1]);
});
