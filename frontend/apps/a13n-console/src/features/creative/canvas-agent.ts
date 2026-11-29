import type { CanvasDocument, CanvasNode } from "./canvas-model";
import type { Asset } from "./asset-media";

export const generationTypes = ["text", "image", "video", "audio"] as const;
export type GenerationType = (typeof generationTypes)[number];

export function generationType(
  node: Pick<CanvasNode, "data">,
): GenerationType | undefined {
  if (node.data.kind === "text" || node.data.kind === "brief") return "text";
  if (node.data.kind === "media") return node.data.medium;
  if (node.data.kind === "operation" && node.data.job)
    return node.data.job.mode === "video"
      ? "video"
      : node.data.job.mode === "agent" && !node.data.job.engine
        ? "text"
        : "image";
}
export function isAnnotation(node: Pick<CanvasNode, "data">) {
  return node.data.kind === "comment" || node.data.kind === "note";
}

// Preserve authored cards and their IDs while retiring the old starter scaffold.
export function upgradeCanvas(doc: CanvasDocument): CanvasDocument {
  const nodes = doc.nodes.flatMap((node): CanvasNode[] => {
    if (node.data.kind !== "agent") return [node];
    const hasWork =
      node.data.text ||
      doc.cardChats?.[node.id] ||
      doc.edges.some(
        (edge) =>
          edge.source === node.id ||
          (edge.target === node.id &&
            edge.id !== "generation" &&
            !edge.id.endsWith("-agent")),
      );
    return hasWork ? [{ ...node, data: { ...node.data, kind: "text" } }] : [];
  });
  const connectable = new Set(
    nodes.filter((n) => !isAnnotation(n)).map((n) => n.id),
  );
  return {
    ...doc,
    nodes,
    edges: doc.edges.filter(
      (e) => connectable.has(e.source) && connectable.has(e.target),
    ),
  };
}

export function canvasAgentContext(doc: CanvasDocument) {
  return [
    'You are the Agent for this entire canvas. Respond in the user’s language. Only when requested to change the canvas, return JSON of the form {"reply":"...","actions":[...]}.',
    'Supported actions: {"op":"add","id":"new1","type":"text|image|video|audio","text":"..."}, {"op":"write","id":"existing text node id","text":"..."}, {"op":"connect","source":"id","target":"id"}. Use new IDs as aliases within this response. Annotations are read-only. For a media node, text describes the desired output.',
    JSON.stringify({
      project: doc.project,
      nodes: doc.nodes.map((n) => ({
        id: n.id,
        type: generationType(n) ?? n.data.kind,
        text: n.data.text,
        asset: n.data.asset?.name,
      })),
      links: doc.edges.map((e) => [e.source, e.target]),
    }),
  ].join("\n");
}

export type CanvasAction =
  | { op: "add"; id: string; type: GenerationType; text: string }
  | { op: "write"; id: string; text: string }
  | { op: "connect"; source: string; target: string };

export function canvasReply(output: unknown) {
  const plain = typeof output === "string" ? output : JSON.stringify(output);
  let value = output;
  if (typeof value === "string") {
    try {
      value = JSON.parse(
        value
          .trim()
          .replace(/^\x60\x60\x60(?:json)?\s*|\s*\x60\x60\x60$/gi, ""),
      );
    } catch {
      return { reply: plain };
    }
  }
  if (
    !value ||
    typeof value !== "object" ||
    !("actions" in value) ||
    !Array.isArray(value.actions) ||
    !("reply" in value) ||
    typeof value.reply !== "string"
  )
    return { reply: plain };
  const actions: CanvasAction[] = [];
  for (const a of value.actions.slice(0, 64)) {
    if (!a || typeof a !== "object") continue;
    if (
      a.op === "add" &&
      typeof a.id === "string" &&
      generationTypes.includes(a.type) &&
      typeof a.text === "string"
    )
      actions.push({ op: "add", id: a.id, type: a.type, text: a.text });
    if (
      a.op === "write" &&
      typeof a.id === "string" &&
      typeof a.text === "string"
    )
      actions.push({ op: "write", id: a.id, text: a.text });
    if (
      a.op === "connect" &&
      typeof a.source === "string" &&
      typeof a.target === "string"
    )
      actions.push({ op: "connect", source: a.source, target: a.target });
  }
  return { reply: value.reply, actions };
}
export function applyCanvasActions(
  doc: CanvasDocument,
  actions: CanvasAction[],
  turnId: string,
) {
  let nodes = [...doc.nodes];
  const edges = [...doc.edges];
  const aliases = new Map<string, string>();
  let y =
    Math.max(
      0,
      ...nodes.map(
        (n) => n.position.y + (n.height ?? n.measured?.height ?? 230),
      ),
    ) + 56;
  for (const [index, a] of actions.entries()) {
    if (a.op === "add") {
      if (aliases.has(a.id) || nodes.some((n) => n.id === a.id)) continue;
      const id = turnId + "-node-" + index;
      aliases.set(a.id, id);
      nodes.push({
        id,
        type: "card",
        position: { x: 200, y },
        data: {
          kind: a.type === "text" ? "text" : "media",
          medium: a.type === "text" ? undefined : a.type,
          text: a.text,
        },
      });
      y += 290;
    } else if (a.op === "write") {
      const id = aliases.get(a.id) ?? a.id;
      nodes = nodes.map((n) =>
        n.id === id && generationType(n) === "text"
          ? { ...n, data: { ...n.data, text: a.text, content: undefined } }
          : n,
      );
    } else {
      const from = nodes.find(
        (n) => n.id === (aliases.get(a.source) ?? a.source),
      );
      const to = nodes.find(
        (n) => n.id === (aliases.get(a.target) ?? a.target),
      );
      if (
        !from ||
        !to ||
        from === to ||
        isAnnotation(from) ||
        isAnnotation(to) ||
        to.data.kind === "project" ||
        edges.some((e) => e.source === from.id && e.target === to.id)
      )
        continue;
      edges.push({
        id: turnId + "-edge-" + index,
        source: from.id,
        target: to.id,
        sourceHandle: from.data.kind === "project" ? "out" : "out-8",
        targetHandle: "in-8",
      });
    }
  }
  return { ...doc, nodes, edges };
}

export function applyNodeReply(
  doc: CanvasDocument,
  id: string,
  reply: string,
  asset?: Asset,
): CanvasDocument {
  return {
    ...doc,
    nodes: doc.nodes.map((n) => {
      if (n.id !== id || !generationType(n)) return n;
      if (asset)
        return {
          ...n,
          data: {
            ...n.data,
            kind: "media",
            medium: generationType(n) as "image" | "video" | "audio",
            asset,
            text: reply,
            addedAt: Date.now(),
          },
        };
      if (generationType(n) === "text")
        return { ...n, data: { ...n.data, text: reply, content: undefined } };
      return { ...n, data: { ...n.data, text: reply } };
    }),
  };
}
