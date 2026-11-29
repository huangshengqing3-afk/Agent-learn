import type { Client } from "../../service-client";
import { uploadAsset } from "../../shared/api";
import { mediaKind, type Asset } from "./asset-media";

export type ImageReference = { key: string; name: string } & (
  | { asset: Asset; url?: never; file?: never }
  | { url: string; asset?: never; file?: never }
  | { file: File; asset?: never; url?: never }
);
export const assetReferences = (assets: readonly Asset[]) =>
  assets
    .filter((a) => !a.retired_at && mediaKind(a) === "image")
    .map((asset) => ({ key: asset.id, name: asset.name, asset }));
export function coverReference(
  title: string,
  url: string,
  name: string,
): ImageReference {
  return { key: "cover:" + title, url, name };
}
export const distinctRefs = (refs: ImageReference[]) => [
  ...new Map(refs.map((r) => [r.key, r])).values(),
];
export const token = (key: string) =>
  "\uFFF9" + encodeURIComponent(key) + "\uFFFB";
export function fragments(raw: string) {
  return raw.split(/(\uFFF9[^\uFFF9\uFFFB]+\uFFFB)/g);
}
export function refKey(fragment: string) {
  try {
    return decodeURIComponent(fragment.slice(1, -1));
  } catch {
    return "";
  }
}
export type ReferencePart =
  { type: "text"; text: string } | { type: "asset"; asset_id: string };
export async function resolveImageReference(
  ref: ImageReference,
  client: Client,
  workspace: string,
): Promise<Asset> {
  if (ref.asset) return ref.asset;
  if (ref.file) return uploadAsset(client, workspace, ref.file, ref.key);
  const response = await fetch(ref.url);
  if (!response.ok) throw new Error("Could not load preview");
  const blob = await response.blob();
  const name = ref.key.slice(6) + ".webp";
  return uploadAsset(
    client,
    workspace,
    new File([blob], name, { type: blob.type }),
    "studio-cover-" + name,
  );
}
export async function composeMessage(
  raw: string,
  known: ImageReference[],
  attached: Asset[],
  resolve: (ref: ImageReference) => Promise<Asset>,
) {
  const content: ReferencePart[] = [];
  const inline = new Map<string, Asset>();
  const descriptions: string[] = [];
  for (const [index, value] of fragments(raw.trim()).entries()) {
    if (index % 2 === 0) {
      if (value) content.push({ type: "text", text: value });
      descriptions.push(value);
      continue;
    }
    const ref = known.find((r) => r.key === refKey(value));
    if (!ref) throw new Error("Image reference unavailable");
    const asset = inline.get(ref.key) ?? (await resolve(ref));
    inline.set(ref.key, asset);
    content.push({ type: "asset", asset_id: asset.id });
    descriptions.push("@" + ref.name);
  }
  const inlineIds = new Set([...inline.values()].map((a) => a.id));
  const images = [
    ...new Map(
      [...attached, ...inline.values()].map((a) => [a.id, a]),
    ).values(),
  ];
  return {
    text: descriptions.join(""),
    images,
    content: [
      ...images
        .filter((a) => !inlineIds.has(a.id))
        .map((a) => ({ type: "asset" as const, asset_id: a.id })),
      ...content,
    ],
  };
}
