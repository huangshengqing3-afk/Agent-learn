import { Fragment, useEffect, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import * as Menu from "@radix-ui/react-dropdown-menu";
import * as Dialog from "@radix-ui/react-dialog";
import { useQuery } from "@tanstack/react-query";
import { PlusIcon } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { useClient } from "../../auth/context";
import { useWorkspace } from "../../layout/workspace";
import { allPages, data } from "../../shared/api";
import { AssetMedia } from "./asset-media";
import { ImageChips } from "./image-chips";
import {
  assetReferences,
  distinctRefs,
  fragments,
  refKey,
  token,
  type ImageReference,
  type ReferencePart,
} from "./image-references";
import type { Asset } from "./asset-media";
import styles from "./reference-field.module.css";

function LocalThumbnail({ file }: { file: File }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  return url ? <img src={url} alt="" draggable={false} /> : null;
}

export function MessageParts({
  content,
  images,
}: {
  content: ReferencePart[];
  images: Asset[];
}) {
  const groups: (string | Asset[])[] = [];
  for (const part of content) {
    if (part.type === "text") {
      if (part.text) groups.push(part.text);
      continue;
    }
    const image = images.find((a) => a.id === part.asset_id);
    if (!image) continue;
    const last = groups.at(-1);
    if (Array.isArray(last)) last.push(image);
    else groups.push([image]);
  }
  return (
    <>
      {groups.map((group, i) =>
        typeof group === "string" ? (
          <Fragment key={i}>{group}</Fragment>
        ) : (
          <ImageChips key={i} images={group} />
        ),
      )}
    </>
  );
}

type Props = {
  value: string;
  change: (value: string) => void;
  local: ImageReference[];
  known: ImageReference[];
  picked: ImageReference[];
  attach: (refs: ImageReference[]) => void;
  remember: (refs: ImageReference[]) => void;
  add: (files: File[]) => void;
  placeholder: string;
  label: string;
  disabled: boolean;
  upload: boolean;
  plain?: boolean;
  scope: string;
  addMenuHost?: HTMLElement | null | false;
  inputRef?: RefObject<HTMLTextAreaElement | null>;
  pickCanvas?: (apply: (refs: ImageReference[]) => void) => void;
};

export function ReferenceField(props: Props) {
  const { t } = useTranslation(),
    client = useClient(),
    { workspace } = useWorkspace();
  const [mode, setMode] = useState<"library" | "local" | null>(null);
  const [filter, setFilter] = useState(""),
    [selected, setSelected] = useState<ImageReference[]>([]);
  const [mention, setMention] = useState<{
    index: number;
    start: number;
    end: number;
    query: string;
    scope: string;
  } | null>(null);
  const [active, setActive] = useState(0);
  const [limit, setLimit] = useState(36);
  const areas = useRef<Array<HTMLTextAreaElement | null>>([]),
    file = useRef<HTMLInputElement>(null);
  const caret = useRef({ index: 0, start: 0, end: 0 });
  const parts = props.plain ? [props.value] : fragments(props.value);
  const current =
    mention?.scope === props.scope && !props.plain ? mention : null;
  const assets = useQuery({
    queryKey: ["workspace-assets", workspace.id, "dock"],
    enabled: !!current || mode === "library",
    queryFn: ({ signal }) =>
      allPages((cursor) =>
        client
          .workspace(workspace.id)
          .GET("/api/v1/assets", {
            params: { query: { cursor, limit: 50 } },
            signal,
          })
          .then(data),
      ),
  });
  const library =
    current || mode === "library" ? assetReferences(assets.data ?? []) : [];
  const candidates = distinctRefs(
    mode === "library"
      ? library
      : mode === "local"
        ? props.local
        : [...props.picked, ...props.local, ...library],
  ).filter((r) =>
    r.name
      .toLowerCase()
      .includes((mode ? filter : (current?.query ?? "")).toLowerCase()),
  );
  const options = candidates.slice(0, 12);
  function focus(index: number, offset: number) {
    requestAnimationFrame(() => {
      const el = areas.current[index];
      el?.focus();
      el?.setSelectionRange(offset, offset);
    });
  }
  function insert(refs: ImageReference[]) {
    if (!refs.length) return;
    const loc = current ?? mentionRange.current ?? caret.current;
    mentionRange.current = null;
    const index = Math.min(loc.index, parts.length - 1);
    const segment = parts[index] ?? "";
    const start = Math.min(segment.length, loc.start),
      end = Math.max(start, Math.min(segment.length, loc.end));
    props.remember(refs);
    const next = [...parts];
    next[index] =
      segment.slice(0, start) +
      refs.map((r) => token(r.key)).join("") +
      segment.slice(end);
    props.change(next.join(""));
    setMention(null);
    setMode(null);
    const after = index + 2 * refs.length;
    caret.current = { index: after, start: 0, end: 0 };
    focus(after, 0);
  }
  function remove(index: number) {
    const next = [...parts];
    next[index] = "";
    props.change(next.join(""));
    setMention(null);
    focus(index - 1, parts[index - 1].length);
  }
  function updateCaret(index: number, el: HTMLTextAreaElement, allow: boolean) {
    const end = el.selectionEnd,
      start = el.selectionStart;
    caret.current = { index, start, end };
    const match =
      allow && !props.plain && start === end
        ? el.value.slice(0, start).match(/@([^@\r\n]*)$/u)
        : null;
    setMention(
      match
        ? {
            index,
            start: start - match[0].length,
            end,
            query: match[1],
            scope: props.scope,
          }
        : null,
    );
    setActive(0);
  }
  const mentionRange = useRef<typeof mention>(null);
  const offerLibrary = props.addMenuHost === false;
  const optionCount = options.length + Number(offerLibrary);
  function openPicker(which: "local" | "library") {
    mentionRange.current = current;
    setMention(null);
    setSelected([]);
    setFilter("");
    setLimit(36);
    setMode(which);
  }
  const anchor = current
    ? areas.current[current.index]?.getBoundingClientRect()
    : null;
  const above = anchor && anchor.top > window.innerHeight - anchor.bottom;
  const picture = (r: ImageReference) =>
    r.file ? (
      <LocalThumbnail file={r.file} />
    ) : r.asset ? (
      <AssetMedia asset={r.asset} />
    ) : (
      <img src={r.url} alt="" draggable={false} />
    );
  const addMenu = !props.plain && (
    <>
      <Menu.Root>
        <Menu.Trigger
          className={styles.plus}
          disabled={props.disabled}
          aria-label={t("Add images")}
        >
          <PlusIcon size={16} />
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Content
            className={styles.menu}
            side="top"
            align="start"
            sideOffset={6}
            onCloseAutoFocus={(e) => e.preventDefault()}
          >
            <Menu.Item
              className={styles.item}
              onSelect={() =>
                props.pickCanvas
                  ? props.pickCanvas(props.attach)
                  : openPicker("local")
              }
            >
              {t(
                props.pickCanvas ? "Select from canvas" : "Select from project",
              )}
            </Menu.Item>
            <Menu.Item
              className={styles.item}
              onSelect={() => openPicker("library")}
            >
              {t("Select from asset library")}
            </Menu.Item>
            {props.upload && (
              <Menu.Item
                className={styles.item}
                onSelect={() => file.current?.click()}
              >
                {t("Upload images")}
              </Menu.Item>
            )}
          </Menu.Content>
        </Menu.Portal>
      </Menu.Root>
      <input
        type="file"
        accept="image/*"
        hidden
        multiple
        ref={file}
        onChange={(e) => {
          props.add(Array.from(e.target.files ?? []));
          e.target.value = "";
        }}
      />
    </>
  );
  return (
    <div className={styles.field} data-split={parts.length > 1 || undefined}>
      {props.addMenuHost === undefined
        ? addMenu
        : props.addMenuHost && createPortal(addMenu, props.addMenuHost)}
      <div className={styles.sentence}>
        {parts.map((part, i) => {
          if (i % 2) {
            const key = refKey(part),
              ref = props.known.find((r) => r.key === key);
            return ref ? (
              <ImageChips
                key={i}
                images={[ref]}
                remove={() => remove(i)}
                disabled={props.disabled}
              />
            ) : null;
          }
          return (
            <textarea
              key={i}
              ref={(el) => {
                areas.current[i] = el;
                if (i === 0 && props.inputRef) props.inputRef.current = el;
              }}
              rows={parts.length === 1 ? 2 : 1}
              maxLength={props.plain ? 1000 : undefined}
              aria-label={props.label}
              data-scroll-content
              placeholder={parts.length === 1 ? props.placeholder : ""}
              value={part}
              disabled={props.disabled}
              onSelect={(e) => {
                const a = e.currentTarget;
                caret.current = {
                  index: i,
                  start: a.selectionStart,
                  end: a.selectionEnd,
                };
              }}
              onClick={(e) => updateCaret(i, e.currentTarget, true)}
              onBlur={() => setMention(null)}
              onChange={(e) => {
                const next = [...parts];
                next[i] = e.target.value;
                props.change(next.join(""));
                updateCaret(i, e.currentTarget, true);
              }}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229)
                  return;
                if (
                  current &&
                  ["Escape", "ArrowDown", "ArrowUp", "Enter"].includes(e.key)
                ) {
                  e.preventDefault();
                  e.stopPropagation();
                  if (e.key === "Escape") setMention(null);
                  else if (e.key === "Enter") {
                    if (options[active]) insert([options[active]]);
                    else if (offerLibrary) openPicker("library");
                  } else if (optionCount)
                    setActive(
                      (active +
                        (e.key === "ArrowDown" ? 1 : -1) +
                        optionCount) %
                        optionCount,
                    );
                  return;
                }
                const input = e.currentTarget;
                if (
                  input.selectionStart === input.selectionEnd &&
                  !e.shiftKey
                ) {
                  if (
                    e.key === "ArrowLeft" &&
                    i > 0 &&
                    input.selectionStart === 0
                  ) {
                    e.preventDefault();
                    focus(i - 2, parts[i - 2].length);
                    return;
                  }
                  if (
                    e.key === "ArrowRight" &&
                    i + 2 < parts.length &&
                    input.selectionEnd === part.length
                  ) {
                    e.preventDefault();
                    focus(i + 2, 0);
                    return;
                  }
                  if (
                    e.key === "Delete" &&
                    i + 2 < parts.length &&
                    input.selectionEnd === part.length
                  ) {
                    e.preventDefault();
                    remove(i + 1);
                    return;
                  }
                }
                if (
                  e.key === "Backspace" &&
                  i > 0 &&
                  e.currentTarget.selectionStart === 0 &&
                  e.currentTarget.selectionEnd === 0
                ) {
                  e.preventDefault();
                  remove(i - 1);
                }
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  e.currentTarget.form?.requestSubmit();
                }
              }}
            />
          );
        })}
      </div>
      {current &&
        anchor &&
        createPortal(
          <div
            style={{
              left: Math.max(8, Math.min(anchor.left, window.innerWidth - 268)),
              ...(above
                ? { bottom: window.innerHeight - anchor.top + 4 }
                : { top: anchor.bottom + 4 }),
              maxHeight: Math.max(
                68,
                Math.min(
                  270,
                  (above ? anchor.top : window.innerHeight - anchor.bottom) -
                    12,
                ),
              ),
            }}
            onMouseDown={(e) => e.preventDefault()}
            className={styles.suggestions}
            role="listbox"
            aria-label={t("Reference image")}
          >
            {options.map((r, i) => (
              <button
                role="option"
                aria-selected={i === active}
                type="button"
                key={r.key}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => insert([r])}
              >
                {picture(r)}
                <span>{r.name}</span>
              </button>
            ))}
            {offerLibrary && (
              <button
                type="button"
                role="option"
                aria-selected={active === options.length}
                onClick={() => openPicker("library")}
              >
                {t("Select from asset library")}
              </button>
            )}
            {!options.length && (
              <small>
                {t(
                  assets.isLoading
                    ? "Loading…"
                    : assets.isError
                      ? "Could not load assets"
                      : "No matching images",
                )}
              </small>
            )}
          </div>,
          document.body,
        )}
      <Dialog.Root
        open={!!mode}
        onOpenChange={(open) => {
          if (!open) {
            mentionRange.current = null;
            setMode(null);
          }
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className={styles.overlay} />
          <Dialog.Content
            className={styles.dialog}
            aria-describedby={undefined}
          >
            <Dialog.Title>
              {t(
                mode === "local"
                  ? "Select from project"
                  : "Select from asset library",
              )}
            </Dialog.Title>
            <input
              aria-label={t("Search images")}
              placeholder={t("Search images")}
              value={filter}
              onChange={(e) => {
                setFilter(e.target.value);
                setLimit(36);
              }}
            />
            <div className={styles.grid}>
              {candidates.slice(0, limit).map((r) => (
                <button
                  type="button"
                  key={r.key}
                  aria-pressed={selected.some((s) => s.key === r.key)}
                  onClick={() =>
                    setSelected((prev) =>
                      prev.some((s) => s.key === r.key)
                        ? prev.filter((s) => s.key !== r.key)
                        : [...prev, r],
                    )
                  }
                >
                  {picture(r)}
                  <span>{r.name}</span>
                </button>
              ))}
              {candidates.length > limit && (
                <button type="button" onClick={() => setLimit(limit + 36)}>
                  {t("More images")}
                </button>
              )}
              {!candidates.length && (
                <small>
                  {t(
                    mode === "library" && assets.isLoading
                      ? "Loading…"
                      : mode === "library" && assets.isError
                        ? "Could not load assets"
                        : "No matching images",
                  )}
                </small>
              )}
            </div>
            <footer>
              <Dialog.Close>{t("Cancel")}</Dialog.Close>
              <button
                type="button"
                disabled={!selected.length}
                onClick={() => {
                  if (mentionRange.current) insert(selected);
                  else props.attach(selected);
                  setMode(null);
                }}
              >
                {t("Insert references")} ({selected.length})
              </button>
            </footer>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
