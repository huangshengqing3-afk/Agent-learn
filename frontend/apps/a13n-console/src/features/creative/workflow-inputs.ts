import { mediaKind, type Asset } from "./asset-media";
import type { CanvasDocument } from "./canvas-model";
import { projects } from "./studio-projects";

export type WorkflowInput = {
  id: string;
  nodeId: string;
  name: string;
  kind: string;
} & ({ asset: Asset; url?: never } | { url: string; asset?: never });

export function workflowInputs(
  doc: CanvasDocument,
  projectImages: Asset[] = [],
) {
  return doc.nodes.flatMap<WorkflowInput>((node) => {
    const photos = node.data.projectTitle ? [] : projectImages;
    const project = projects.find(
      (p) => p.title === (node.data.projectTitle ?? doc.project),
    );
    if (node.data.kind === "project" && !photos.length && project)
      return [
        {
          id: node.id,
          nodeId: node.id,
          name: project.title + ".webp",
          kind: "image",
          url: project.cover,
        },
      ];
    const assets =
      node.data.kind === "project"
        ? photos.slice(0, 3)
        : node.data.asset
          ? [node.data.asset]
          : [];
    return assets
      .filter((asset) => !asset.retired_at)
      .map((asset) => ({
        id: node.data.kind === "project" ? node.id + "/" + asset.id : node.id,
        nodeId: node.id,
        name: asset.name,
        kind: mediaKind(asset),
        asset,
      }));
  });
}

export function connectedInputs(
  doc: CanvasDocument,
  inputs: WorkflowInput[],
  target: string,
) {
  const upstream = new Set(
    doc.edges
      .filter((edge) => edge.target === target)
      .map((edge) => edge.source),
  );
  return inputs.filter((input) => upstream.has(input.nodeId));
}
