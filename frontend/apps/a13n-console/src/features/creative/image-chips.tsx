import {
  useEffect,
  useRef,
  useState,
  type DragEvent,
  type ClipboardEvent,
} from "react";
import { XIcon } from "@phosphor-icons/react";
import { Tooltip, TooltipPopup, TooltipTrigger } from "a13n-ui";
import { useTranslation } from "react-i18next";
import { useClient } from "../../auth/context";
import { useWorkspace } from "../../layout/workspace";

import { AssetMedia, type Asset } from "./asset-media";
import styles from "./image-chips.module.css";

import {
  distinctRefs,
  resolveImageReference,
  type ImageReference,
} from "./image-references";

export function useImageDraft(scope: string) {
  const client = useClient(),
    { workspace } = useWorkspace();
  const [groups, setGroups] = useState<Record<string, ImageReference[]>>({});
  const [mentions, setMentions] = useState<Record<string, ImageReference[]>>(
    {},
  );
  const uploads = useRef(new WeakMap<ImageReference, Promise<Asset>>());
  const picked = groups[scope] ?? [],
    known = distinctRefs([...picked, ...(mentions[scope] ?? [])]);
  function attach(refs: ImageReference[]) {
    setGroups((prev) => ({
      ...prev,
      [scope]: distinctRefs([...(prev[scope] ?? []), ...refs]),
    }));
  }
  async function resolve(ref: ImageReference) {
    let pending = uploads.current.get(ref);
    if (!pending) {
      pending = resolveImageReference(ref, client, workspace.id).catch(
        (error) => {
          uploads.current.delete(ref);
          throw error;
        },
      );
      uploads.current.set(ref, pending);
    }
    return pending;
  }
  return {
    images: picked,
    known,
    attach,
    resolve,
    add: (files: File[]) =>
      attach(
        files
          .filter((f) => f.type.startsWith("image/"))
          .map((file) => ({ file, name: file.name, key: crypto.randomUUID() })),
      ),
    remove: (key: string) =>
      setGroups((prev) => ({
        ...prev,
        [scope]: (prev[scope] ?? []).filter((r) => r.key !== key),
      })),
    remember: (refs: ImageReference[]) =>
      setMentions((prev) => ({
        ...prev,
        [scope]: distinctRefs([...(prev[scope] ?? []), ...refs]),
      })),
    save: () => Promise.all(picked.map(resolve)),
    clear: () => {
      setGroups((prev) => ({ ...prev, [scope]: [] }));
      setMentions((prev) => ({ ...prev, [scope]: [] }));
    },
  };
}

export function imageInputEvents(add: (files: File[]) => void) {
  return {
    onDragOver(e: DragEvent) {
      if (
        !Array.from(e.dataTransfer.items).some(
          (i) => i.kind === "file" && i.type.startsWith("image/"),
        )
      )
        return;
      e.preventDefault();
      e.stopPropagation();
      e.dataTransfer.dropEffect = "copy";
    },
    onDrop(e: DragEvent) {
      const files = Array.from(e.dataTransfer.files).filter((f) =>
        f.type.startsWith("image/"),
      );
      if (!files.length) return;
      e.preventDefault();
      e.stopPropagation();
      add(files);
    },
    onPaste(e: ClipboardEvent) {
      const files = Array.from(e.clipboardData.files).filter((f) =>
        f.type.startsWith("image/"),
      );
      if (!files.length) return;
      e.preventDefault();
      e.stopPropagation();
      add(files);
    },
  };
}

function Chip({
  image,
  remove,
  disabled,
}: {
  image: ImageReference | Asset;
  remove?: () => void;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const file = "file" in image ? image.file : undefined;
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  const name = image.name;
  const picture = (full: boolean) =>
    "key" in image && !image.asset ? (
      (image.url || url) && (
        <img src={image.url || url} alt={full ? name : ""} draggable={false} />
      )
    ) : (
      <AssetMedia asset={"key" in image ? image.asset! : image} full={full} />
    );
  return (
    <span className={styles.item}>
      <Tooltip>
        <TooltipTrigger
          render={
            <button type="button" className={styles.thumb} aria-label={name} />
          }
        >
          {picture(false)}
        </TooltipTrigger>
        <TooltipPopup className={styles.preview} sideOffset={8}>
          {picture(true)}
          <span>{name}</span>
        </TooltipPopup>
      </Tooltip>
      {remove && (
        <button
          type="button"
          className={styles.remove}
          aria-label={t("Remove image") + " · " + name}
          disabled={disabled}
          onClick={remove}
        >
          <XIcon size={10} weight="bold" />
        </button>
      )}
    </span>
  );
}

export function ImageChips({
  images,
  remove,
  disabled,
}: {
  images: readonly (ImageReference | Asset)[];
  remove?: (key: string) => void;
  disabled?: boolean;
}) {
  if (!images.length) return null;
  return (
    <span className={styles.pill}>
      {images.map((image, index) => {
        const key = "key" in image ? image.key : image.id;
        return (
          <Chip
            key={key + "-" + index}
            image={image}
            remove={remove ? () => remove(key) : undefined}
            disabled={disabled}
          />
        );
      })}
    </span>
  );
}
