import { memo } from "react";
import { PlusIcon, PlayIcon } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { useAuth } from "../../auth/context";
import { AssetMedia, mediaKind, type Asset } from "./asset-media";
import type { StudioProject } from "./studio-projects";
import { ClippedPaperFace } from "./folder-paperclip";
import styles from "./project-folder.module.css";

type Photo = { id: string; asset?: Asset; cover?: string };
function Papers() {
  return (
    <span className={styles.pocket}>
      <ClippedPaperFace />
    </span>
  );
}

export function NewProjectFolder() {
  const { t } = useTranslation();
  return (
    <span className={styles.folder} aria-hidden="true">
      <span className={styles.back} />
      <Papers />
      <span className={styles.createLabel}>
        <PlusIcon />
        <span>{t("Create project")}</span>
      </span>
    </span>
  );
}

const emptyFiles: Asset[] = [];

export const ProjectFolder = memo(function ProjectFolder({
  project,
  files = emptyFiles,
}: {
  project: StudioProject;
  files?: Asset[];
}) {
  const { t } = useTranslation();
  const user = useAuth().data?.user.value;
  const name = user?.name?.trim() || user?.email?.split("@")[0];
  const title = project.displayName ?? t(project.title);
  const summary = (project.summary || t(project.brief))
    .trim()
    .split(/[。！？!?\n]|\.\s/)[0];
  const assets = new Map(
    [...(project.media ?? []), ...files].map((asset) => [asset.id, asset]),
  );
  const photos: Photo[] = Array.from(assets.values())
    .filter(
      (asset) =>
        !asset.retired_at && ["image", "video"].includes(mediaKind(asset)),
    )
    .map((asset) => ({ id: asset.id, asset }));
  if (project.cover && !files.length)
    photos.push({ id: "cover", cover: project.cover });
  return (
    <span className={styles.folder} aria-hidden="true">
      <span className={styles.back} />
      <span className={styles.heading}>
        <span>{title}</span>
        {name && <span className={styles.byline}>by {name}</span>}
      </span>
      <Papers />
      <span className={styles.stack}>
        {photos.map((photo, index) => {
          // Bounded offsets keep even very deep piles attached to the sleeve.
          const angle = index === 0 ? 2 : Math.sin(index * 2.4) * 11;
          const x = index === 0 ? 0 : Math.sin(index * 1.9) * 21;
          const y = index === 0 ? 0 : Math.cos(index * 2.3) * 5;
          return (
            <span
              key={photo.id}
              className={styles.print}
              data-folder-photo={photo.id}
              style={{
                zIndex: photos.length - index,
                transform: `translate(${x}%, ${y}%) rotate(${angle}deg)`,
              }}
            >
              {photo.asset ? (
                <AssetMedia asset={photo.asset} videoPreview />
              ) : (
                <img src={photo.cover} alt="" draggable={false} />
              )}
              {photo.asset && mediaKind(photo.asset) === "video" && (
                <PlayIcon className={styles.videoBadge} weight="fill" />
              )}
            </span>
          );
        })}
        {!photos.length && <span className={styles.emptySlot} />}
      </span>
      {summary && <span className={styles.summary}>{summary}</span>}
    </span>
  );
});
