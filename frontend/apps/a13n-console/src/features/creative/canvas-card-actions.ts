import type { CanvasNode } from "./canvas-model";
import type { Asset } from "./asset-media";

export type CardAction =
  | "comment"
  | "save-card"
  | "edit-card"
  | "share-card"
  | "copy-card"
  | "paste"
  | "duplicate-card"
  | "delete-card"
  | "report-card";
export type CardSnapshot = Pick<CanvasNode, "data" | "width" | "height">;
export function snapshotCard(
  node: CanvasNode,
  project: string | undefined,
  photo: Asset | undefined,
  text: string,
): CardSnapshot {
  if (node.data.kind === "project" && photo)
    return { data: { kind: "media", text: "", asset: photo } };
  if (node.data.kind === "project")
    return {
      data: { ...node.data, projectTitle: project },
      width: node.width,
      height: node.height,
    };
  if (node.data.kind === "operation" || node.data.kind === "agent")
    return { data: { kind: "text", text } };
  return { data: { ...node.data }, width: node.width, height: node.height };
}

// The clipboard carries an opaque reference. Asset descriptors remain in the originating
// browser and workspace. A paste never executes a copied generation job.
const prefix = "a13n-card:";
function clipboardKey(workspace: string, user: string | undefined) {
  return JSON.stringify(["a13n.card-clipboard.v1", workspace, user]);
}
export function copyCardData(
  workspace: string,
  user: string | undefined,
  card: CardSnapshot,
) {
  const token = prefix + crypto.randomUUID();
  localStorage.setItem(
    clipboardKey(workspace, user),
    JSON.stringify({ token, card }),
  );
  return token;
}
export function readCardData(
  workspace: string,
  user: string | undefined,
  text: string,
): CardSnapshot | undefined {
  if (!text.startsWith(prefix)) return;
  try {
    const entry = JSON.parse(
      localStorage.getItem(clipboardKey(workspace, user)) ?? "null",
    );
    if (entry?.token === text && entry.card?.data) return entry.card;
  } catch {
    /* The external clipboard can still hold ordinary text. */
  }
}
export function isCardToken(text: string) {
  return text.startsWith(prefix);
}

// Native paste events can omit web custom types. HTML keeps the card reference
// across that boundary while plain-text editors receive the readable label.
export function cardClipboardHtml(token: string, label: string) {
  const span = document.createElement("span");
  span.dataset.a13nCard = token;
  span.textContent = label;
  return span.outerHTML;
}
export function tokenFromCardHtml(html: string) {
  return html.match(/\bdata-a13n-card=["'](a13n-card:[a-f0-9-]{36})["']/i)?.[1];
}

export function besideCard(source: CanvasNode, nodes: CanvasNode[]) {
  const x =
    source.position.x + (source.width ?? source.measured?.width ?? 280) + 42;
  let y = source.position.y;
  for (const node of [...nodes].sort((a, b) => a.position.y - b.position.y)) {
    const w = node.width ?? node.measured?.width ?? 280;
    const bottom =
      node.position.y + (node.height ?? node.measured?.height ?? 195);
    if (
      !node.hidden &&
      node.id !== source.id &&
      x < node.position.x + w + 12 &&
      x + 280 + 12 > node.position.x &&
      y < bottom + 12 &&
      y + 195 + 12 > node.position.y
    )
      y = bottom + 24;
  }
  return { x, y };
}
