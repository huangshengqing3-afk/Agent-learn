import type { CanvasDocument, CanvasNode } from "./canvas-model";
import type { Asset } from "./asset-media";

export const workflowModes = {
  agent: "Reference generation",
  variant: "Image variants",
  video: "Image to video",
  mask: "Local repaint",
};
export type WorkflowMode = keyof typeof workflowModes;
export type Recipe = {
  mode: WorkflowMode;
  prompt: string;
  model: string;
  ratio: string;
  agentModel?: string;
  directions?: string;
};
export type RecipeTemplate = Recipe & { id: string; name: string };
export type WorkflowJob = Recipe & {
  engine?: "glm-image";
  seed: number;
  sourceIds: string[];
  ticket: string;
  entryId?: string;
  threadId?: string;
  sessionId?: string;
  state: "queued" | "done" | "failed";
  message?: string;
};
export function recipeKey(workspace: string, user: string) {
  return JSON.stringify(["a13n.workflow-templates.v1", workspace, user]);
}
export function readRecipes(key: string): RecipeTemplate[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
    return Array.isArray(list)
      ? list.filter(
          (item) =>
            item &&
            Object.hasOwn(workflowModes, item.mode) &&
            ["id", "name", "model", "prompt", "ratio"].every(
              (k) => typeof item[k] === "string",
            ),
        )
      : [];
  } catch {
    return [];
  }
}
export function saveRecipe(key: string, name: string, recipe: Recipe) {
  const entry = {
    id: crypto.randomUUID(),
    name: name.trim(),
    mode: recipe.mode,
    prompt: recipe.prompt,
    ratio: recipe.ratio,
    model: recipe.model,
    ...(recipe.agentModel ? { agentModel: recipe.agentModel } : {}),
    ...(recipe.directions ? { directions: recipe.directions } : {}),
  };
  localStorage.setItem(key, JSON.stringify([entry, ...readRecipes(key)]));
}
export function addOperation(
  doc: CanvasDocument,
  id: string,
  job: WorkflowJob,
  anchor: string,
): CanvasDocument {
  if (doc.nodes.some((n) => n.id === id)) return doc;
  const parent = doc.nodes.find((n) => n.id === anchor);
  const peers = doc.edges.filter((e) => e.source === anchor).length;
  const position =
    job.engine === "glm-image"
      ? {
          x: parent?.position.x ?? 0,
          y:
            Math.max(
              0,
              ...doc.nodes.map(
                (n) => n.position.y + (n.height ?? n.measured?.height ?? 420),
              ),
            ) + 90,
        }
      : job.mode === "variant"
        ? {
            x: (parent?.position.x ?? 0) + peers * 620,
            y: (parent?.position.y ?? 0) + (parent?.height ?? 420) + 90,
          }
        : {
            x: (parent?.position.x ?? 0) + (parent?.width ?? 280) + 90,
            y: (parent?.position.y ?? 0) + peers * 480,
          };
  const sources = [...new Set([anchor, ...job.sourceIds])].filter((s) =>
    doc.nodes.some((n) => n.id === s),
  );
  return {
    ...doc,
    nodes: [
      ...doc.nodes,
      {
        id,
        type: "card",
        position,
        data: { kind: "operation", text: job.prompt, job },
      },
    ],
    edges: [
      ...doc.edges,
      ...sources.map((source) => ({
        id: source + "-" + id,
        source,
        target: id,
        sourceHandle: source === "project" ? "out" : "out-8",
        targetHandle: "in-8",
      })),
    ],
  };
}
export function finishOperation(
  doc: CanvasDocument,
  id: string,
  assets: Asset[],
  state: "done" | "failed",
  message?: string,
): CanvasDocument {
  const op = doc.nodes.find((n) => n.id === id);
  if (!op?.data.job || op.data.job.state !== "queued") return doc;
  const results: CanvasNode[] = assets.map((asset, i) => ({
    id: id + "-" + asset.id,
    type: "card",
    position:
      op.data.job!.mode === "variant"
        ? { x: op.position.x + i * 590, y: op.position.y + 300 }
        : { x: op.position.x + 350 + i * 590, y: op.position.y },
    data: {
      kind: "media",
      asset,
      text: "",
      addedAt: Date.now(),
      batchIndex: i,
      recipe: op.data.job?.engine ? undefined : op.data.job,
    },
  }));
  return {
    ...doc,
    nodes: [
      ...doc.nodes.map((n) =>
        n === op
          ? {
              ...n,
              data: { ...n.data, job: { ...op.data.job!, state, message } },
            }
          : n,
      ),
      ...results,
    ],
    edges: [
      ...doc.edges,
      ...results.map((n) => ({
        id: "result-" + n.id,
        source: id,
        target: n.id,
        sourceHandle: "out-8",
        targetHandle: "in-8",
      })),
    ],
  };
}
