import { projects } from "./studio-projects";
import type { Edge, Node, Viewport } from "@xyflow/react";

import type { Asset } from "./asset-media";

import type { CardChat } from "./card-chat";
import type { Recipe, WorkflowJob } from "./workflow-model";

type CardKind =
  | "project"
  | "brief"
  | "note"
  | "agent"
  | "media"
  | "operation"
  | "comment"
  | "text";
export type CanvasNode = Node<
  {
    kind: CardKind;
    text: string;
    asset?: Asset;
    images?: Asset[];
    content?: import("./image-references").ReferencePart[];
    projectTitle?: string;
    feedback?: boolean;
    medium?: "image" | "video" | "audio";
    job?: WorkflowJob;
    recipe?: Recipe;
    addedAt?: number;
    batchIndex?: number;
  },
  "card"
>;
export type CanvasDocument = {
  id: string;
  project?: string;
  recipe?: Recipe;
  cardChats?: Record<string, CardChat>;
  thread?: {
    sessionId: string;
    threadId: string;
    runId?: string;
    entryId?: string;
  };
  nodes: CanvasNode[];
  edges: Edge[];
  editedAt?: number;
  viewport?: Viewport;
  lastMovedPicture?: string | null;
};

export function canvasKey(workspace: string, user: string, id: string) {
  return JSON.stringify(["a13n.canvas.v1", workspace, user, id]);
}

export function createCanvas(
  text: string,
  project?: string,
  thread?: CanvasDocument["thread"],
): CanvasDocument {
  function card(kind: CardKind, x: number, y: number, value = ""): CanvasNode {
    return {
      id: kind,
      type: "card",
      position: { x, y },
      data: { kind, text: value },
    };
  }
  return {
    id: crypto.randomUUID(),
    editedAt: Date.now(),
    project,
    thread,
    nodes: [
      ...(project && projects.some((p) => p.title === project)
        ? [card("project", 0, 150)]
        : []),
      ...(text || thread ? [card("brief", 276, 108, text)] : []),
    ],
    edges: [],
  };
}

export function localCanvases(workspace: string, user: string) {
  const docs: CanvasDocument[] = [];
  const prefix = canvasKey(workspace, user, "").slice(0, -3);
  try {
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith(prefix)) continue;
      try {
        const doc = JSON.parse(localStorage.getItem(key) ?? "null");
        if (
          doc &&
          typeof doc.id === "string" &&
          key === canvasKey(workspace, user, doc.id) &&
          Array.isArray(doc.nodes) &&
          Array.isArray(doc.edges)
        )
          docs.push(doc);
      } catch {
        /* Skip an unreadable saved canvas. */
      }
    }
  } catch {
    /* Navigation is still available without browser storage. */
  }
  return docs;
}

export const galleryChanged = "a13n:gallery-changed";
export const mediaAdded = "a13n:canvas-media-added";

// Persist to the original board even if the user has left it during an upload.
export function attachCanvasMedia(
  key: string,
  node: CanvasNode,
  fill = false,
  expected?: string,
) {
  const board: CanvasDocument | null = JSON.parse(
    localStorage.getItem(key) ?? "null",
  );
  if (!board || !Array.isArray(board.nodes))
    throw new Error("Canvas unavailable in this browser");
  const nodes = insertCanvasMedia(board.nodes, node, fill, expected);
  if (nodes === board.nodes) return;
  board.nodes = nodes;
  board.editedAt = Date.now();
  localStorage.setItem(key, JSON.stringify(board));
  window.dispatchEvent(
    new CustomEvent(mediaAdded, { detail: { key, node, fill, expected } }),
  );
  window.dispatchEvent(new Event(galleryChanged));
}

export function insertCanvasMedia(
  nodes: CanvasNode[],
  node: CanvasNode,
  fill: boolean,
  expected?: string,
) {
  const existing = nodes.find((n) => n.id === node.id);
  if (!fill) return existing ? nodes : [...nodes, node];
  if (
    !existing ||
    existing.data.kind !== "media" ||
    existing.data.asset?.id !== expected
  )
    return nodes;
  return nodes.map((n) =>
    n === existing
      ? {
          ...n,
          width: node.width,
          height: node.height,
          data: { ...node.data, medium: n.data.medium },
        }
      : n,
  );
}
