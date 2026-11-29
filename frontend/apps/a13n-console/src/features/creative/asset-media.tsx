import { useEffect, useState } from "react";
import {
  FilmStripIcon,
  ImageSquareIcon,
  MusicNoteIcon,
  FileIcon,
} from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useClient } from "../../auth/context";
import { useWorkspace } from "../../layout/workspace";
import { data, type Schema } from "../../shared/api";
import type { Client } from "../../service-client";

export type Asset = Schema["Asset"];
const mediaTypes = new Map([
  ["mp3", "audio/mpeg"],
  ["wav", "audio/wav"],
  ["m4a", "audio/mp4"],
  ["flac", "audio/flac"],
  ["ogg", "audio/ogg"],
  ["mp4", "video/mp4"],
  ["m4v", "video/mp4"],
  ["mov", "video/quicktime"],
  ["webm", "video/webm"],
  ["mkv", "video/x-matroska"],
  ["avi", "video/x-msvideo"],
]);

function mediaType(name: string, type: string) {
  if (
    !type ||
    type === "application/octet-stream" ||
    type === "application/mp4"
  ) {
    const extension = /\.([^.]+)$/.exec(name)?.[1].toLowerCase();
    return mediaTypes.get(extension ?? "") ?? type;
  }
  return type;
}

export function canvasMediaFile(file: File): File[] {
  const type = mediaType(file.name, file.type);
  if (!/^(image|video|audio)\//.test(type)) return [];
  if (type === file.type) return [file];
  return [
    new File([file], file.name, { type, lastModified: file.lastModified }),
  ];
}

export function mediaKind(asset: Asset) {
  return mediaType(asset.name, asset.content_type).split("/")[0];
}
export function assetContent(
  client: Client,
  workspace: string,
  id: string,
  signal?: AbortSignal,
) {
  return client
    .workspace(workspace)
    .GET("/api/v1/assets/{asset_id}/content", {
      params: { path: { asset_id: id } },
      parseAs: "blob",
      signal,
    })
    .then(data);
}
export function MediaIcon({ asset }: { asset: Asset }) {
  const Icon =
    { image: ImageSquareIcon, video: FilmStripIcon, audio: MusicNoteIcon }[
      mediaKind(asset)
    ] ?? FileIcon;
  return <Icon aria-hidden="true" />;
}
export function AssetMedia({
  asset,
  full = false,
  videoPreview = false,
}: {
  asset: Asset;
  full?: boolean;
  videoPreview?: boolean;
}) {
  const { t } = useTranslation();
  const client = useClient();
  const { workspace } = useWorkspace();
  const kind = mediaKind(asset);
  const load =
    !asset.retired_at &&
    (kind === "image" ||
      (kind === "audio" && full) ||
      (kind === "video" && (full || videoPreview || asset.size < 5_000_000)));
  const query = useQuery({
    queryKey: ["asset-media", workspace.id, asset.id, asset.version],
    queryFn: ({ signal }) =>
      assetContent(client, workspace.id, asset.id, signal),
    enabled: load,
    staleTime: Infinity,
    gcTime: 30_000,
    retry: false,
  });
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!query.data) {
      setUrl("");
      return;
    }
    const uri = URL.createObjectURL(query.data);
    setUrl(uri);
    return () => URL.revokeObjectURL(uri);
  }, [query.data]);
  const [failedVideoUrl, setFailedVideoUrl] = useState("");
  if (full && query.isError)
    return <p role="alert">{t("Could not load preview")}</p>;
  if (!url) return <MediaIcon asset={asset} />;
  if (kind === "image")
    return <img src={url} alt={full ? asset.name : ""} draggable={false} />;
  if (kind === "video" && failedVideoUrl === url)
    return full ? (
      <p role="status">{t("This video format cannot be played here")}</p>
    ) : (
      <MediaIcon asset={asset} />
    );
  if (kind === "video")
    return (
      <video
        src={videoPreview ? url + "#t=0.1" : url}
        onError={() => setFailedVideoUrl(url)}
        muted={!full}
        playsInline
        controls={full}
        preload={videoPreview ? "auto" : "metadata"}
      />
    );
  if (full && kind === "audio") return <audio src={url} controls />;
  return <MediaIcon asset={asset} />;
}
