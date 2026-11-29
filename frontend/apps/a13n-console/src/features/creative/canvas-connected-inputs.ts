import type { CanvasDocument, CanvasNode } from "./canvas-model";
import { generationType, isAnnotation } from "./canvas-agent";
import type { ImageReference } from "./image-references";

export type ConnectedInputs = {
  texts: { id: string; text: string }[];
  media: ImageReference[];
};

export function connectedMaterials(
  doc: CanvasDocument,
  target: string,
  references: (node: CanvasNode) => ImageReference[],
): ConnectedInputs {
  const sources = new Set(
    doc.edges.filter((e) => e.target === target).map((e) => e.source),
  );
  const texts: ConnectedInputs["texts"] = [];
  const media = new Map<string, ImageReference>();
  for (const node of doc.nodes) {
    if (!sources.has(node.id) || isAnnotation(node)) continue;
    const job = node.data.job;
    const text = (
      job?.state === "done" && job.message ? job.message : node.data.text
    ).trim();
    if (generationType(node) === "text" && text)
      texts.push({ id: node.id, text });
    if (node.data.asset && !node.data.asset.retired_at) {
      const asset = node.data.asset;
      media.set(asset.id, { key: asset.id, name: asset.name, asset });
    }
    for (const ref of references(node)) media.set(ref.key, ref);
  }
  return { texts, media: [...media.values()] };
}

// The image endpoint accepts 1000 Unicode code points. Reserve the user's
// instruction first and share the remaining space between upstream texts.
export function imageReferencePrompt(
  instruction: string,
  texts: ConnectedInputs["texts"],
) {
  const parts = texts.map((ref) => Array.from(ref.text));
  let budget =
    1000 -
    Array.from(instruction).length -
    Math.max(0, parts.length - (instruction ? 0 : 1)) * 2;
  const full = [...texts.map((ref) => ref.text), instruction]
    .filter(Boolean)
    .join("\n\n");
  if (
    !parts.length ||
    parts.reduce((sum, part) => sum + part.length, 0) <= budget
  )
    return { prompt: full, shortened: false, missing: false };

  // Short references leave their unused share for longer ones.
  const lengths = parts.map(() => 0);
  const bySize = parts
    .map((part, index) => ({ index, size: part.length }))
    .sort((a, b) => a.size - b.size);
  for (const [i, { index, size }] of bySize.entries()) {
    lengths[index] = Math.min(
      size,
      Math.max(0, Math.floor(budget / (parts.length - i))),
    );
    budget -= lengths[index];
  }
  return {
    prompt: [
      ...parts.map((p, i) => p.slice(0, lengths[i]).join("")),
      instruction,
    ]
      .filter(Boolean)
      .join("\n\n"),
    shortened: parts.some((p, i) => p.length > lengths[i]),
    missing: lengths.some((n) => n === 0),
  };
}
