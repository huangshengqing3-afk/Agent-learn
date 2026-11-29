import { useCallback, useReducer } from "react";
import type { CanvasDocument } from "./canvas-model";

type Graph = Pick<CanvasDocument, "nodes" | "edges">;
type Step = { before: Graph; after: Graph; group?: string };
export type History = {
  doc: CanvasDocument | null;
  past: Step[];
  future: Step[];
};
type Update = (doc: CanvasDocument | null) => CanvasDocument | null;
type Action =
  | { type: "update"; update: Update; record?: true | string }
  | { type: "undo" | "redo" };
const transient = new Set(["dragging", "resizing", "selected", "measured"]);

// Replay only the fields changed by this edit. Results arriving from a running
// job, the current viewport and other unrelated edits stay on the board.
function replay<T extends { id: string }>(
  current: T[],
  from: T[],
  to: T[],
): T[] {
  const originals = new Map(from.map((item) => [item.id, item]));
  const desired = new Map(to.map((item) => [item.id, item]));
  const items = current.flatMap((item) => {
    const old = originals.get(item.id);
    const next = desired.get(item.id);
    if (!old || old === next) return [item];
    if (!next) return [];
    const result = { ...item };
    for (const key of new Set([
      ...Object.keys(old),
      ...Object.keys(next),
    ]) as Set<keyof T>) {
      if (transient.has(String(key)) || old[key] === next[key]) continue;
      if (key in next) result[key] = next[key];
      else delete result[key];
    }
    return [result];
  });
  const present = new Set(items.map((item) => item.id));
  to.forEach((item, index) => {
    if (!originals.has(item.id) && !present.has(item.id))
      items.splice(index, 0, {
        ...item,
        selected: false,
        dragging: false,
        resizing: false,
      });
  });
  return items;
}

export function canvasHistory(state: History, action: Action): History {
  if (action.type === "update") {
    const doc = action.update(state.doc);
    if (!doc || !state.doc || doc === state.doc)
      return doc === state.doc ? state : { ...state, doc };
    if (!action.record) {
      // Do not coalesce a gesture across an independent background graph update.
      const last = state.past.at(-1);
      if (
        last?.group &&
        (doc.nodes !== state.doc.nodes || doc.edges !== state.doc.edges)
      )
        return {
          ...state,
          doc,
          past: [...state.past.slice(0, -1), { ...last, group: undefined }],
        };
      return { ...state, doc };
    }
    const group = typeof action.record === "string" ? action.record : undefined;
    const last = state.past.at(-1);
    const merge = group && last?.group === group;
    const before = merge ? last.before : state.doc;
    return {
      doc,
      past: [
        ...(merge ? state.past.slice(0, -1) : state.past.slice(-49)),
        { before, after: doc, group },
      ],
      future: [],
    };
  }
  const undo = action.type === "undo";
  const stack = undo ? state.past : state.future;
  const step = stack.at(-1);
  if (!step || !state.doc) return state;
  const [from, to] = undo
    ? [step.after, step.before]
    : [step.before, step.after];
  const nodes = replay(state.doc.nodes, from.nodes, to.nodes);
  const ids = new Set(nodes.map((n) => n.id));
  const edges = replay(state.doc.edges, from.edges, to.edges).filter(
    (e) => ids.has(e.source) && ids.has(e.target),
  );
  return {
    doc: { ...state.doc, nodes, edges, editedAt: Date.now() },
    past: undo ? stack.slice(0, -1) : [...state.past, step],
    future: undo ? [...state.future, step] : stack.slice(0, -1),
  };
}
export function useCanvasHistory(load: () => CanvasDocument | null) {
  const [state, dispatch] = useReducer(canvasHistory, load, (init) => ({
    doc: init(),
    past: [],
    future: [],
  }));
  const setDoc = useCallback(
    (update: Update, record?: true | string) =>
      dispatch({ type: "update", update, record }),
    [],
  );
  return { ...state, setDoc, dispatch };
}
