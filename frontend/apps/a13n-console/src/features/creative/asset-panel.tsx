import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeftIcon,
  ArrowsInSimpleIcon,
  ArrowsOutSimpleIcon,
  BookmarkSimpleIcon,
  BooksIcon,
  DownloadSimpleIcon,
  FilmStripIcon,
  ListBulletsIcon,
  MagnifyingGlassIcon,
  SquaresFourIcon,
  UploadSimpleIcon,
  XIcon,
} from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { useAuth, useClient } from "../../auth/context";
import { useWorkspace } from "../../layout/workspace";
import { allPages, data, uploadAsset } from "../../shared/api";
import { downloadBlob } from "../../shared/download";
import { ErrorNotice } from "../../shared/feedback";
import { creativeTemplates } from "./templates";
import { AssetMedia, assetContent, mediaKind, type Asset } from "./asset-media";
import { AssetResults } from "./asset-results";
import styles from "./asset-panel.module.css";

const ease = [0.22, 1, 0.36, 1] as const;
type PanelProps = {
  open: boolean;
  close: () => void;
  docked: boolean;
  librarySearch?: { name: string };
};
export default function AssetPanel({
  open,
  close,
  docked,
  librarySearch,
}: PanelProps) {
  return (
    <AnimatePresence>
      {open && (
        <PanelContents
          key="assets"
          close={close}
          docked={docked}
          librarySearch={librarySearch}
        />
      )}
    </AnimatePresence>
  );
}
function PanelContents({
  close,
  docked,
  librarySearch,
}: Omit<PanelProps, "open">) {
  const { t } = useTranslation(),
    client = useClient(),
    cache = useQueryClient();
  const { workspace, basePath, can } = useWorkspace();
  const user = useAuth().data?.user.value.id;
  const shelfKey = JSON.stringify([
    "a13n.cinemap.assets.v1",
    workspace.id,
    user,
  ]);
  const [cinemap, setCinemap] = useState(false);
  function readShelf(): string[] {
    const values: unknown = JSON.parse(localStorage.getItem(shelfKey) ?? "[]");
    return Array.isArray(values)
      ? values.filter((v): v is string => typeof v === "string")
      : [];
  }
  const [shelf, setShelf] = useState<string[]>(() => {
    try {
      return readShelf();
    } catch {
      return [];
    }
  });
  const [shelfError, setShelfError] = useState(false);
  function updateShelf(ids: Set<string>, remove: boolean) {
    try {
      const next = new Set(readShelf());
      for (const id of ids) {
        if (remove) next.delete(id);
        else next.add(id);
      }
      const values = [...next];
      localStorage.setItem(shelfKey, JSON.stringify(values));
      setShelf(values);
      setShelfError(false);
      return true;
    } catch {
      setShelfError(true);
      return false;
    }
  }
  const reduced = useReducedMotion();
  const [expanded, setExpanded] = useState(false),
    [list, setList] = useState(false);
  const [tab, setTab] = useState("Generation history"),
    [kind, setKind] = useState("all"),
    [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Set<string> | null>(null),
    [preview, setPreview] = useState<Asset | null>(null);
  const [drag, setDrag] = useState(false);
  const input = useRef<HTMLInputElement>(null),
    panel = useRef<HTMLElement>(null);
  const focusBeforePreview = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (librarySearch) {
      setTab("Media library");
      setKind("all");
      setQuery(librarySearch.name);
      setCinemap(false);
      setSelected(null);
      setPreview(null);
    }
  }, [librarySearch]);
  const template = tab === "Templates";
  const assets = useQuery({
    queryKey: ["workspace-assets", workspace.id, "dock"],
    enabled: !template,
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
  const files = (assets.data ?? [])
    .filter(
      (asset) =>
        !asset.retired_at &&
        (!cinemap || shelf.includes(asset.id)) &&
        (tab !== "Generation history" ||
          !!asset.source?.run_id ||
          !!asset.source?.image_job_id) &&
        (kind === "all" || mediaKind(asset) === kind) &&
        asset.name
          .toLocaleLowerCase()
          .includes(query.trim().toLocaleLowerCase()),
    )
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  const upload = useMutation({
    mutationFn: async (files: { file: File; key: string }[]) => {
      for (const { file, key } of files)
        await uploadAsset(client, workspace.id, file, key);
    },
    onSettled: () =>
      cache.invalidateQueries({ queryKey: ["workspace-assets", workspace.id] }),
  });
  const download = useMutation({
    mutationFn: async (items: Asset[]) => {
      if (items.length === 1) {
        const a = items[0];
        downloadBlob(await assetContent(client, workspace.id, a.id), a.name);
        return;
      }
      const { zipSync } = await import("fflate");
      const contents: Record<string, Uint8Array> = Object.create(null);
      for (const [i, a] of items.entries())
        contents[i + 1 + "-" + a.name.replace(/[/\\]/g, "_")] = new Uint8Array(
          await (await assetContent(client, workspace.id, a.id)).arrayBuffer(),
        );
      const packed = zipSync(contents, { level: 0 });
      downloadBlob(
        new Blob([new Uint8Array(packed)], { type: "application/zip" }),
        "assets.zip",
      );
    },
  });
  const changeTab = (value: string) => {
    setTab(value);
    setKind("all");
    setQuery("");
    setSelected(null);
  };
  function receive(files: File[]) {
    if (!can("write") || !files.length || upload.isPending) return;
    setCinemap(false);
    changeTab("Media library");
    upload.mutate(files.map((file) => ({ file, key: crypto.randomUUID() })));
  }
  function leavePreview() {
    setPreview(null);
    requestAnimationFrame(() => {
      const el = focusBeforePreview.current;
      (el?.isConnected ? el : panel.current)?.focus({ preventScroll: true });
    });
  }
  useEffect(() => {
    panel.current?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    function key(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      const target = event.target;
      if (
        target instanceof Element &&
        target.closest('[role="dialog"],[role="menu"]') &&
        !panel.current?.contains(target)
      )
        return;
      event.preventDefault();
      if (preview) leavePreview();
      else close();
    }
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [preview, close]);
  const transitions = { duration: reduced ? 0 : 0.16, ease };
  const iconButton = (
    label: string,
    icon: React.ReactNode,
    click: () => void,
    pressed?: boolean,
  ) => (
    <button
      type="button"
      className={styles.icon}
      aria-label={t(label)}
      title={t(label)}
      aria-pressed={pressed}
      onClick={click}
    >
      {icon}
    </button>
  );
  const searchLabel = t(
    tab === "Generation history"
      ? "Search history"
      : template
        ? "Search templates"
        : "Search library",
  );
  const templates = creativeTemplates(t).filter((item) =>
    item.title.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()),
  );
  return (
    <motion.section
      role="dialog"
      aria-modal="false"
      aria-label={t("Asset library")}
      tabIndex={-1}
      ref={panel}
      data-dock-pullup="true"
      data-expanded={expanded}
      data-docked={docked}
      data-drag={drag}
      className={styles.panel}
      initial={{ height: 0, opacity: 0 }}
      animate={{ height: "auto", opacity: 1 }}
      exit={{ height: 0, opacity: 0 }}
      transition={transitions}
      onDragOverCapture={(e) => {
        if (e.dataTransfer.types.includes("Files")) {
          e.preventDefault();
          e.dataTransfer.dropEffect = can("write") ? "copy" : "none";
          setDrag(can("write"));
        }
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null))
          setDrag(false);
      }}
      onDropCapture={(e) => {
        if (e.dataTransfer.types.includes("Files")) {
          e.preventDefault();
          e.stopPropagation();
          setDrag(false);
          receive(Array.from(e.dataTransfer.files));
        }
      }}
    >
      <div className={styles.frame}>
        <div className={styles.browserBody} inert={!!preview}>
          <header className={styles.head}>
            <h2>{t("Asset library")}</h2>
            {iconButton(
              expanded ? "Reduce panel" : "Expand panel",
              expanded ? <ArrowsInSimpleIcon /> : <ArrowsOutSimpleIcon />,
              () => setExpanded((v) => !v),
            )}
            {iconButton("Close", <XIcon />, close)}
          </header>
          <div className={styles.tabs}>
            {["Generation history", "Media library", "Templates"].map(
              (label) => (
                <button
                  key={label}
                  aria-pressed={label === tab}
                  onClick={() => {
                    setCinemap(false);
                    changeTab(label);
                  }}
                >
                  {t(label)}
                </button>
              ),
            )}
            {!template && (
              <div className={styles.views}>
                {iconButton(
                  "List view",
                  <ListBulletsIcon />,
                  () => setList(true),
                  list,
                )}
                {iconButton(
                  "Grid view",
                  <SquaresFourIcon />,
                  () => setList(false),
                  !list,
                )}
              </div>
            )}
          </div>
          {!template && (
            <div className={styles.filters}>
              {[
                ["all", "All"],
                ["image", "Image"],
                ["video", "Video"],
                ["audio", "Audio"],
              ].map(([id, label]) => (
                <button
                  key={id}
                  aria-pressed={kind === id}
                  onClick={() => {
                    setKind(id);
                    setSelected(null);
                  }}
                >
                  {t(label)}
                </button>
              ))}
              <div className={styles.spacer} />
              {tab === "Media library" &&
                (shelf.length > 0 || cinemap) &&
                iconButton(
                  "Cinemap collection in this browser",
                  <BookmarkSimpleIcon weight={cinemap ? "fill" : "regular"} />,
                  () => {
                    setCinemap(!cinemap);
                    changeTab("Media library");
                  },
                  cinemap,
                )}
              {!cinemap &&
                tab === "Media library" &&
                can("write") &&
                iconButton("Upload a file", <UploadSimpleIcon />, () =>
                  input.current?.click(),
                )}
              <button
                aria-pressed={!!selected}
                onClick={() => setSelected(selected ? null : new Set())}
              >
                {t(selected ? "Cancel" : "Select")}
              </button>
            </div>
          )}
          <input
            ref={input}
            type="file"
            hidden
            multiple
            onChange={(e) => {
              receive(Array.from(e.target.files ?? []));
              e.target.value = "";
            }}
          />
          <label className={styles.search}>
            <MagnifyingGlassIcon />
            <input
              aria-label={searchLabel}
              placeholder={searchLabel}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setSelected(null);
              }}
            />
          </label>
          <ErrorNotice
            error={
              upload.error || download.error || (!template && assets.error)
            }
            retry={
              upload.isError && upload.variables
                ? () => upload.mutate(upload.variables!)
                : !template && assets.isError
                  ? () => void assets.refetch()
                  : undefined
            }
          />
          {shelfError && (
            <p role="alert">{t("Could not save collection in this browser")}</p>
          )}
          {upload.isPending && <p role="status">{t("Uploading files")}</p>}
          {template && templates.length > 0 ? (
            <div className={styles.templateList}>
              {templates.map((item) => (
                <Link
                  key={item.title}
                  to={{
                    pathname: basePath + "/sessions/new",
                    search: new URLSearchParams({
                      message: item.message,
                    }).toString(),
                  }}
                  onClick={close}
                  aria-disabled={!can("run")}
                  onClickCapture={(e) => {
                    if (!can("run")) {
                      e.preventDefault();
                      e.stopPropagation();
                    }
                  }}
                >
                  <item.Icon />
                  <div>
                    <strong>{item.title}</strong>
                    <small>{item.description}</small>
                  </div>
                </Link>
              ))}
            </div>
          ) : !template && files.length > 0 ? (
            <AssetResults
              key={tab + kind + query + list + expanded}
              items={files}
              list={list}
              selection={selected}
              expanded={expanded}
              onPick={(a) => {
                if (selected) {
                  const next = new Set(selected);
                  if (next.has(a.id)) next.delete(a.id);
                  else next.add(a.id);
                  setSelected(next);
                } else {
                  focusBeforePreview.current =
                    document.activeElement as HTMLElement;
                  setPreview(a);
                }
              }}
            />
          ) : (
            (!assets.isError || template) && (
              <div className={styles.empty}>
                {template ? <BooksIcon /> : <FilmStripIcon />}
                <span>
                  {t(
                    !template && assets.isPending
                      ? "Loading"
                      : query || kind !== "all" || template
                        ? "No results"
                        : cinemap
                          ? "No assets in Cinemap yet"
                          : tab === "Generation history"
                            ? "No generated assets yet"
                            : "No files yet",
                  )}
                </span>
                {!template &&
                  !query &&
                  kind === "all" &&
                  !assets.isPending &&
                  (cinemap || tab === "Generation history") && (
                    <button
                      onClick={() => {
                        setCinemap(false);
                        changeTab("Media library");
                      }}
                    >
                      {t("Browse media library")}
                    </button>
                  )}
              </div>
            )
          )}
          <AnimatePresence>
            {selected && selected.size > 0 && (
              <motion.div
                initial={{ y: "140%" }}
                animate={{ y: 0 }}
                exit={{ y: "140%" }}
                transition={transitions}
                className={styles.bulk}
              >
                <span>{t("{{count}} selected", { count: selected.size })}</span>
                <button
                  type="button"
                  onClick={() => {
                    if (selected && updateShelf(selected, cinemap)) {
                      setSelected(null);
                      if (!cinemap) {
                        setCinemap(true);
                        changeTab("Media library");
                      }
                    }
                  }}
                >
                  {t(cinemap ? "Remove from Cinemap" : "Add to Cinemap")}
                </button>
                <button
                  disabled={download.isPending}
                  onClick={() =>
                    download.mutate(files.filter((a) => selected.has(a.id)))
                  }
                >
                  <DownloadSimpleIcon />
                  {t("Download")}
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        <AnimatePresence>
          {preview && (
            <motion.div
              className={styles.preview}
              key={preview.id}
              initial={{ x: "100%", opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: "100%", opacity: 0 }}
              transition={transitions}
            >
              <header>
                <button
                  autoFocus
                  className={styles.icon}
                  aria-label={t("Back")}
                  onClick={leavePreview}
                >
                  <ArrowLeftIcon />
                </button>
                <strong>{preview.name}</strong>
                {iconButton("Close", <XIcon />, close)}
              </header>
              <div className={styles.player}>
                <AssetMedia key={preview.id} asset={preview} full />
              </div>
              <button
                className={styles.download}
                disabled={download.isPending}
                onClick={() => download.mutate([preview])}
              >
                <DownloadSimpleIcon />
                {t("Download")}
              </button>
              <ErrorNotice error={download.error} />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.section>
  );
}
