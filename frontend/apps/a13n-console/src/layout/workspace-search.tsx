import { Autocomplete } from "a13n-ui";
import * as Dialog from "@radix-ui/react-dialog";
import {
  ChatCircleIcon,
  FileIcon,
  FolderOpenIcon,
  NotePencilIcon,
  TextTIcon,
} from "@phosphor-icons/react";
import { useMemo, useRef, useState, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import type { CanvasDocument } from "../features/creative/canvas-model";
import styles from "./workspace-search.module.css";

type Item = { canvasId?: string; label: string; to: string; chat?: string };
type Folder = { name: string; items: Item[] };
const scopes = ["Actions", "Chats", "Projects", "Files", "Text"] as const;
type Scope = (typeof scopes)[number];
type Result = {
  id: string;
  label: string;
  context?: string;
  to?: string;
  node?: string;
  shortcut?: string;
};
const icons = {
  Actions: NotePencilIcon,
  Chats: ChatCircleIcon,
  Projects: FolderOpenIcon,
  Files: FileIcon,
  Text: TextTIcon,
};

export function WorkspaceSearch({
  library,
  shared,
  docs,
  createProject,
  close,
  leaveSidebar,
  opener,
}: {
  library: Folder[];
  shared: Folder[];
  docs: CanvasDocument[];
  createProject?: () => void;
  close: () => void;
  leaveSidebar: () => void;
  opener: RefObject<HTMLElement | null>;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [scope, setScope] = useState<Scope | "All">("All");
  const [query, setQuery] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const modifier = /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl+";
  const canCreate = !!createProject;
  const groups = useMemo(() => {
    const buckets: Record<Scope, Result[]> = {
      Actions: [],
      Chats: [],
      Projects: [],
      Files: [],
      Text: [],
    };
    if (canCreate)
      buckets.Actions.push({
        id: "create",
        label: t("Create project"),
        shortcut: modifier + "N",
      });
    buckets.Actions.push({
      id: "browse",
      label: t("Open project"),
      shortcut: modifier + "O",
    });
    const byCanvas = new Map(docs.map((doc) => [doc.id, doc]));
    const chats = new Map<string, Result>();
    for (const folder of library)
      for (const item of folder.items) {
        const base = { label: item.label, context: folder.name, to: item.to };
        buckets.Projects.push({ ...base, id: item.to });
        if (item.chat)
          chats.set(item.chat, { ...base, to: item.chat, id: item.chat });
        const id = item.canvasId;
        if (!id) continue;
        for (const node of byCanvas.get(id)?.nodes ?? []) {
          const asset = node.data?.asset;
          const text = node.data?.text?.trim();
          const result = {
            ...base,
            id: item.to + "#" + node.id,
            node: node.id,
          };
          if (asset?.name) buckets.Files.push({ ...result, label: asset.name });
          else if (
            text &&
            (node.data.kind === "brief" || node.data.kind === "note")
          )
            buckets.Text.push({ ...result, label: text });
        }
      }
    for (const folder of shared)
      for (const item of folder.items)
        chats.set(item.to, {
          id: item.to,
          label: item.label,
          to: item.to,
          context: folder.name,
        });
    buckets.Chats = [...chats.values()];
    return scopes
      .filter((s) => scope === "All" || scope === s)
      .map((value) => ({ value, items: buckets[value] }))
      .filter((g) => g.items.length);
  }, [docs, library, shared, scope, canCreate, modifier, t]);
  function selectScope(next: typeof scope) {
    setScope(next);
    input.current?.focus();
  }
  function select(item: Result | null) {
    if (!item) return;
    if (item.id === "browse") {
      setQuery("");
      selectScope("Projects");
      return;
    }
    close();
    if (item.id === "create") createProject?.();
    else if (item.to) {
      leaveSidebar();
      void navigate(item.to, {
        state: item.node ? { searchNode: item.node } : null,
      });
    }
  }
  return (
    <Dialog.Root
      open
      onOpenChange={(v) => {
        if (!v) close();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className={styles.scrim} />
        <Dialog.Content
          aria-describedby={undefined}
          className={styles.panel}
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            input.current?.focus();
          }}
          onCloseAutoFocus={(e) => {
            if (opener.current?.isConnected) {
              e.preventDefault();
              opener.current.focus();
            }
          }}
          onKeyDownCapture={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === "Escape") {
              e.preventDefault();
              e.stopPropagation();
              close();
              return;
            }
            if (!(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey || e.repeat)
              return;
            const key = e.key.toLowerCase();
            if (key === "o" || (key === "n" && createProject)) {
              e.preventDefault();
              select({ id: key === "o" ? "browse" : "create", label: "" });
            }
          }}
        >
          <Dialog.Title className="sr-only">{t("Search A13n")}</Dialog.Title>
          <Autocomplete.Root
            inline
            open
            autoHighlight="always"
            value={query}
            onValueChange={setQuery}
            items={groups}
            itemToStringValue={(item) => item.label}
            filter={(item, term) =>
              (item.label + " " + (item.context ?? ""))
                .toLocaleLowerCase()
                .includes(term.trim().toLocaleLowerCase())
            }
          >
            <Autocomplete.Input
              ref={input}
              className={styles.input}
              placeholder={t("Search A13n")}
              aria-label={t("Search A13n")}
            />
            <div className={styles.body}>
              <Autocomplete.Empty className={styles.empty}>
                {t("No results")}
              </Autocomplete.Empty>
              <Autocomplete.List
                aria-label={t("Search results")}
                className={styles.list}
              >
                {(group: { value: Scope; items: Result[] }) => (
                  <Autocomplete.Group key={group.value} items={group.items}>
                    <Autocomplete.GroupLabel className={styles.heading}>
                      {t(
                        group.value === "Actions"
                          ? "Quick actions"
                          : group.value,
                      )}
                    </Autocomplete.GroupLabel>
                    <Autocomplete.Collection>
                      {(item: Result) => {
                        const Icon =
                          item.id === "browse"
                            ? FolderOpenIcon
                            : icons[group.value];
                        return (
                          <Autocomplete.Item
                            key={item.id}
                            value={item}
                            onClick={() => select(item)}
                            className={styles.option}
                          >
                            <Icon aria-hidden="true" />
                            <span className={styles.label}>{item.label}</span>
                            {item.shortcut ? (
                              <kbd>{item.shortcut}</kbd>
                            ) : (
                              item.context && <small>{item.context}</small>
                            )}
                          </Autocomplete.Item>
                        );
                      }}
                    </Autocomplete.Collection>
                  </Autocomplete.Group>
                )}
              </Autocomplete.List>
            </div>
          </Autocomplete.Root>
          <div
            className={styles.filters}
            role="group"
            aria-label={t("Filter results")}
          >
            {(["All", ...scopes] as const).map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={scope === s}
                onClick={() => selectScope(s)}
              >
                {t(s)}
              </button>
            ))}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
