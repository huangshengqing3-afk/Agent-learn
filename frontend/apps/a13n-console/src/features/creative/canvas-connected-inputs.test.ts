import { expect, it } from "vitest";
import {
  connectedMaterials,
  imageReferencePrompt,
} from "./canvas-connected-inputs";
import { createCanvas } from "./canvas-model";

it("reads current directly connected content once and drops disconnected inputs", () => {
  const board = createCanvas("first draft");
  const source = board.nodes[0];
  board.nodes.push(
    { ...source, id: "memo", data: { kind: "note", text: "review only" } },
    { ...source, id: "earlier", data: { kind: "text", text: "prior source" } },
  );
  board.edges = [
    { id: "wire-1", source: source.id, target: "output" },
    { id: "wire-2", source: source.id, target: "output" },
    { id: "memo-wire", source: "memo", target: "output" },
    { id: "previous", source: "earlier", target: source.id },
  ];
  const read = () => connectedMaterials(board, "output", () => []);
  source.data.text = "updated draft";
  expect(read().texts).toEqual([{ id: source.id, text: "updated draft" }]);
  board.edges = [];
  expect(read()).toEqual({ texts: [], media: [] });
});

it("reserves space for the instruction and fits Unicode references to the image API limit", () => {
  const refs = [
    { id: "long", text: "🥭".repeat(1500) },
    { id: "short", text: "sketch" },
  ];
  const result = imageReferencePrompt("海报", refs);
  expect(Array.from(result.prompt)).toHaveLength(1000);
  expect(result.prompt).toBe("🥭".repeat(988) + "\n\nsketch\n\n海报");
  expect(result.shortened).toBe(true);
  expect(result.missing).toBe(false);
  expect(imageReferencePrompt("a".repeat(999), refs).missing).toBe(true);
});
