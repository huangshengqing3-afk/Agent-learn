import { describe, it, expect } from "vitest";
import { createCanvas } from "./canvas-model";
import type { Asset } from "./asset-media";
import {
  addOperation,
  finishOperation,
  saveRecipe,
  readRecipes,
  recipeKey,
  type WorkflowJob,
} from "./workflow-model";
import { workflowInputs, connectedInputs } from "./workflow-inputs";
import { buildGraph } from "./comfy-workflow";

const job: WorkflowJob = {
  mode: "variant",
  model: "studio.safetensors",
  ratio: "9:16",
  prompt: "cool daylight",
  sourceIds: ["photo"],
  seed: 123,
  ticket: "test",
  state: "queued",
};
const photo = {
  id: "a1",
  name: "product.png",
  content_type: "image/png",
  retired_at: null,
} as Asset;
describe("creative workflows", () => {
  it("submits connected media once and keeps completed branches beside their source", () => {
    const board = createCanvas("draft");
    board.nodes.push({
      id: "photo",
      type: "card",
      position: { x: 0, y: 0 },
      data: { kind: "media", asset: photo, text: "" },
    });
    board.edges.push(
      { id: "image-wire", source: "photo", target: "agent" },
      { id: "duplicate-wire", source: "photo", target: "agent" },
    );
    expect(
      connectedInputs(board, workflowInputs(board), "agent").map(
        (input) => input.asset?.id,
      ),
    ).toEqual(["a1"]);
    const branch = addOperation(board, "op", job, "photo");
    const complete = finishOperation(
      branch,
      "op",
      [{ ...photo, id: "new" }],
      "done",
    );
    expect(complete.nodes.find((n) => n.id === "photo")).toEqual(
      board.nodes.at(-1),
    );
    expect(complete.nodes.at(-1)?.data.recipe?.model).toBe(job.model);
    expect(complete.edges.at(-1)?.source).toBe("op");
    expect(finishOperation(complete, "op", [photo], "done")).toBe(complete);
  });
  it("edits a saved project's bundled cover and addresses individual folder photos", () => {
    const board = createCanvas("draft", "Room Tone");
    const inputs = workflowInputs(board);
    expect(inputs).toHaveLength(1);
    expect(inputs[0]).toMatchObject({
      nodeId: "project",
      kind: "image",
      name: "Room Tone.webp",
      url: expect.any(String),
    });
    const photos = workflowInputs(board, [photo, { ...photo, id: "second" }]);
    expect(photos.map((p) => [p.id, p.nodeId, p.asset?.id])).toEqual([
      ["project/a1", "project", "a1"],
      ["project/second", "project", "second"],
    ]);
    expect(workflowInputs(createCanvas(""))).toEqual([]);
  });
  it("submits real first and last image inputs and can omit the end frame", () => {
    const recipe = { ...job, mode: "video" as const };
    const single = buildGraph(recipe, 18, "first.png");
    expect(single.frames.inputs.end_image).toBeUndefined();
    const pair = buildGraph(recipe, 18, "first.png", "last.png");
    expect(pair.first.inputs.image).toBe("first.png");
    expect(pair.last.inputs.image).toBe("last.png");
    expect(pair.frames.inputs.end_image).toEqual(["last", 0]);
    expect(pair.output.class_type).toBe("SaveVideo");
    expect(pair.positive.inputs.text).toBe(recipe.prompt);
  });
  it("preserves the original outside the brush mask and uses the requested seed", () => {
    const recipe = { ...job, mode: "mask" as const };
    expect(() => buildGraph(recipe, 1, "original.png")).toThrow();
    const graph = buildGraph(recipe, 19, "original.png", "mask.png");
    expect(graph.mask.inputs).toEqual({ image: "mask.png", channel: "red" });
    expect(graph.composite.inputs.destination).toEqual(["first", 0]);
    expect(graph.output.inputs.images).toEqual(["composite", 0]);
    expect(graph.sample.inputs.seed).toBe(19);
    const variant = buildGraph(job, 20, "original.png");
    expect(variant.scale.inputs.width).toBe(432);
    expect(variant.sample.inputs.denoise).toBeLessThan(1);
  });
  it("saves reusable settings without copying previous assets or run IDs", () => {
    const key = recipeKey("workspace", "a");
    saveRecipe(key, "Daylight", job);
    const [template] = readRecipes(key);
    expect(template).toMatchObject({
      name: "Daylight",
      prompt: job.prompt,
      model: job.model,
      ratio: job.ratio,
      mode: job.mode,
    });
    expect(template).not.toHaveProperty("sourceIds");
    expect(readRecipes(recipeKey("workspace", "b"))).toEqual([]);
  });
});
