import { Button, Input, ModalFrame } from "a13n-ui";
import * as Menu from "@radix-ui/react-dropdown-menu";
import * as Tabs from "@radix-ui/react-tabs";
import * as Collapsible from "@radix-ui/react-collapsible";
import { WorkspaceSearch } from "./workspace-search";
import {
  DotsThreeVerticalIcon,
  TrashIcon,
  PlusIcon,
  NotePencilIcon,
  MagnifyingGlassIcon,
  BooksIcon,
  SquaresFourIcon,
  FolderIcon,
  FolderOpenIcon,
  HashIcon,
  ChatDotsIcon,
  ListIcon,
} from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { useAuth, useClient } from "../auth/context";
import { allPages, data } from "../shared/api";
import {
  canvasKey,
  galleryChanged,
  localCanvases,
} from "../features/creative/canvas-model";
import {
  changeProject,
  useProjectSettings,
} from "../features/creative/project-settings";
import { projects } from "../features/creative/studio-projects";
import { useWorkspace } from "./workspace";
import { useCreateProject } from "./use-create-project";
import { useAssetDock } from "./asset-dock";
import styles from "./layout.module.css";

type Item = { canvasId?: string; label: string; to: string; chat?: string };
type ProjectAction = "rename" | "delete";
type Folder = { key: string; name: string; items: Item[] };

export function WorkspaceLibrary({
  compact,
  close,
}: {
  compact: boolean;
  close: () => void;
}) {
  const dock = useAssetDock();
  const { createProject, createError } = useCreateProject(close);
  const { t } = useTranslation();
  const { workspace, basePath, can } = useWorkspace();
  const user = useAuth().data?.user.value.id;
  const settings = useProjectSettings(workspace.id, user);
  const [editing, setEditing] = useState<{
    folder: Folder;
    action: ProjectAction;
  } | null>(null);
  const [newName, setNewName] = useState("");
  const [projectError, setProjectError] = useState("");
  const client = useClient();
  const location = useLocation();
  const navigate = useNavigate();
  const [removing, setRemoving] = useState<Item | null>(null);
  const [deleteFailed, setDeleteFailed] = useState(false);
  const home = basePath + "/home";
  const current = location.pathname + location.search;
  const [tab, setTab] = useState("personal");
  const [grid, setGrid] = useState(false);
  const [dialog, setDialog] = useState<"search" | null>(null);
  const [revision, refresh] = useState(0);
  useEffect(() => {
    const changed = () => refresh((n) => n + 1);
    window.addEventListener("storage", changed);
    window.addEventListener(galleryChanged, changed);
    return () => {
      window.removeEventListener("storage", changed);
      window.removeEventListener(galleryChanged, changed);
    };
  }, []);
  const docs = useMemo(
    () => (user ? localCanvases(workspace.id, user) : []),
    [workspace.id, user, location.key, revision],
  );
  const team = useQuery({
    queryKey: ["sidebar-project-sessions", workspace.id],
    enabled: tab === "team" || dialog === "search",
    queryFn: ({ signal }) =>
      allPages((cursor) =>
        client
          .workspace(workspace.id)
          .GET("/api/v1/sessions", {
            params: {
              query: {
                cursor,
                label: ["a13n.studio:home"],
                sort: "updated_at",
                direction: "desc",
              },
            },
            signal,
          })
          .then(data),
      ),
  });
  const library = useMemo(() => {
    const groups = new Map<string, Item[]>();
    for (const doc of docs) {
      const name = doc.project || "Untitled canvas";
      const brief = doc.nodes.find((n) => n.data?.kind === "brief")?.data.text;
      const items = groups.get(name) ?? [];
      items.push({
        canvasId: doc.id,
        label: brief?.trim() || settings.get(name) || t(name),
        to: home + "?canvas=" + encodeURIComponent(doc.id),
        chat:
          doc.thread &&
          basePath +
            "/sessions/" +
            doc.thread.sessionId +
            "/threads/" +
            doc.thread.threadId +
            "?view=chat",
      });
      groups.set(name, items);
    }
    for (const project of projects)
      if (!groups.has(project.title) && settings.get(project.title) !== null)
        groups.set(project.title, [
          {
            label: settings.get(project.title) ?? t(project.title),
            to: home + "?project=" + encodeURIComponent(project.title),
          },
        ]);
    return Array.from(groups, ([name, items]) => ({
      key: name,
      name: settings.get(name) ?? t(name),
      items,
    }));
  }, [docs, t, basePath, home, settings]);
  const shared = useMemo(() => {
    const groups = new Map<string, Item[]>();
    for (const session of team.data ?? []) {
      const name = t(
        session.labels["a13n.project"] || session.title || "Untitled canvas",
      );
      const items = groups.get(name) ?? [];
      items.push({
        label: session.title || name,
        to: basePath + "/sessions/" + session.id,
      });
      groups.set(name, items);
    }
    return Array.from(groups, ([name, items]) => ({ key: name, name, items }));
  }, [team.data, t, basePath]);
  const returnFocus = useRef<HTMLElement | null>(null);
  const show = () => {
    returnFocus.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    setDialog("search");
  };
  function submitProject() {
    if (!editing || !user || !can("run")) return;
    const { folder, action } = editing;
    const name = newName.trim();
    if (action === "rename") {
      if (!name) return;
      if (
        library.some((other) => other.key !== folder.key && other.name === name)
      ) {
        setProjectError(t("A project with this name already exists"));
        return;
      }
    }
    try {
      const ids = changeProject(
        workspace.id,
        user,
        folder.key,
        action === "delete" ? null : name,
      );
      const params = new URLSearchParams(location.search);
      if (
        action === "delete" &&
        location.pathname === home &&
        (ids.includes(params.get("canvas") ?? "") ||
          params.get("project") === folder.key)
      )
        void navigate(home, { replace: true });
      setEditing(null);
    } catch {
      setProjectError(t("Canvas changes could not be saved"));
    }
  }
  const row = (label: string, Icon: typeof PlusIcon, path?: string) => {
    const body = (
      <>
        <Icon size={16} />
        <span className={compact ? "sr-only" : styles.rowText}>{t(label)}</span>
      </>
    );
    return path ? (
      <Link
        className={styles.primaryRow}
        to={path}
        onClick={close}
        title={compact ? t(label) : undefined}
        aria-current={
          current === path || (path === home + "?new=1" && current === home)
            ? "page"
            : undefined
        }
      >
        {body}
      </Link>
    ) : (
      <button
        className={styles.primaryRow}
        onClick={show}
        title={compact ? t(label) : undefined}
      >
        {body}
      </button>
    );
  };
  return (
    <>
      <nav className={styles.primaryNav} aria-label={t("Workspace navigation")}>
        {row("New", NotePencilIcon, home + "?new=1")}
        {row("Search", MagnifyingGlassIcon)}
        <button
          className={styles.primaryRow}
          aria-haspopup="dialog"
          aria-expanded={dock?.open}
          data-open-assets
          onClick={(e) => dock?.toggle(e.currentTarget)}
          title={compact ? t("Asset library") : undefined}
        >
          <BooksIcon size={16} />
          <span className={compact ? "sr-only" : styles.rowText}>
            {t("Asset library")}
          </span>
        </button>
        {row("Apps and templates", SquaresFourIcon, basePath + "/templates")}
      </nav>
      {!compact && (
        <Tabs.Root
          className={styles.library}
          value={tab}
          onValueChange={setTab}
        >
          <div className={styles.libraryBar}>
            <Tabs.List
              aria-label={t("Projects")}
              className={styles.tabs}
              data-tab={tab}
            >
              <Tabs.Trigger value="personal">{t("Personal")}</Tabs.Trigger>
              <Tabs.Trigger value="team">{t("Team")}</Tabs.Trigger>
            </Tabs.List>
            {tab === "personal" && can("run") && (
              <button
                type="button"
                className={styles.smallAction}
                aria-label={t("Create project")}
                title={t("Create project")}
                onClick={createProject}
              >
                <PlusIcon />
              </button>
            )}
            <button
              className={styles.smallAction}
              aria-label={t("Grid view")}
              title={t("Grid view")}
              aria-pressed={grid}
              onClick={() => setGrid(!grid)}
            >
              {grid ? <ListIcon /> : <SquaresFourIcon />}
            </button>
          </div>
          {createError && <p role="alert">{createError}</p>}
          <div className={styles.panelWindow}>
            <div className={styles.panelTrack} data-tab={tab}>
              {(["personal", "team"] as const).map((scope) => (
                <Tabs.Content
                  key={scope}
                  value={scope}
                  forceMount
                  inert={scope !== tab}
                  aria-hidden={scope !== tab}
                  className={styles.folderList}
                  data-grid={grid}
                >
                  {scope === "team" &&
                    (team.isError ? (
                      <button onClick={() => void team.refetch()}>
                        {t("Try again")}
                      </button>
                    ) : team.isPending ? (
                      <p>{t("Loading")}</p>
                    ) : (
                      shared.length === 0 && <p>{t("No team projects yet")}</p>
                    ))}
                  {(scope === "personal" ? library : shared).map((folder) => (
                    <ProjectFolder
                      key={folder.key}
                      folder={folder}
                      current={current}
                      close={close}
                      personal={scope === "personal"}
                      onProjectAction={
                        scope === "personal" && can("run")
                          ? (action) => {
                              setEditing({ folder, action });
                              setNewName(folder.name);
                              setProjectError("");
                            }
                          : undefined
                      }
                      onRemove={
                        scope === "personal" && can("run")
                          ? (item) => {
                              setDeleteFailed(false);
                              setRemoving(item);
                            }
                          : undefined
                      }
                    />
                  ))}
                </Tabs.Content>
              ))}
            </div>
          </div>
        </Tabs.Root>
      )}
      <ModalFrame
        open={!!editing}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
        closeLabel={t("Close")}
        title={t(
          editing?.action === "rename" ? "Rename project" : "Delete project",
        )}
        description={
          editing?.action === "delete"
            ? t("Delete project and its canvases?", {
                name: editing.folder.name,
              })
            : undefined
        }
        footer={
          <>
            <Button variant="outline" onClick={() => setEditing(null)}>
              {t("Cancel")}
            </Button>
            <Button
              variant={editing?.action === "delete" ? "destructive" : "default"}
              disabled={editing?.action === "rename" && !newName.trim()}
              onClick={submitProject}
            >
              {t(editing?.action === "delete" ? "Delete" : "Save")}
            </Button>
          </>
        }
      >
        {editing?.action === "rename" && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitProject();
            }}
          >
            <Input
              aria-label={t("Project name")}
              value={newName}
              onChange={(e) => {
                setNewName(e.target.value);
                setProjectError("");
              }}
            />
          </form>
        )}
        {projectError && <p role="alert">{projectError}</p>}
      </ModalFrame>
      <ModalFrame
        open={!!removing}
        onOpenChange={(open) => {
          if (!open) setRemoving(null);
        }}
        title={t("Delete canvas")}
        description={t("Delete canvas named {{name}}?", {
          name: removing?.label,
        })}
        closeLabel={t("Close")}
        footer={
          <>
            <Button variant="outline" onClick={() => setRemoving(null)}>
              {t("Cancel")}
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                if (!removing?.canvasId || !user || !can("run")) return;
                try {
                  localStorage.removeItem(
                    canvasKey(workspace.id, user, removing.canvasId),
                  );
                } catch {
                  setDeleteFailed(true);
                  return;
                }
                window.dispatchEvent(new Event(galleryChanged));
                if (
                  location.pathname === home &&
                  new URLSearchParams(location.search).get("canvas") ===
                    removing.canvasId
                )
                  void navigate(home, { replace: true });
                setRemoving(null);
              }}
            >
              {t("Delete")}
            </Button>
          </>
        }
      >
        {deleteFailed && (
          <p role="alert">{t("Canvas changes could not be saved")}</p>
        )}
      </ModalFrame>
      {dialog === "search" && (
        <WorkspaceSearch
          library={library}
          shared={shared}
          docs={docs}
          createProject={can("run") ? createProject : undefined}
          opener={returnFocus}
          close={() => setDialog(null)}
          leaveSidebar={close}
        />
      )}
    </>
  );
}

function ProjectFolder({
  folder,
  current,
  close,
  personal,
  onRemove,
  onProjectAction,
}: {
  folder: Folder;
  current: string;
  close: () => void;
  personal: boolean;
  onRemove?: (item: Item) => void;
  onProjectAction?: (action: ProjectAction) => void;
}) {
  const { t } = useTranslation();
  const active = folder.items.some((i) => i.to === current);
  const [open, setOpen] = useState(active);
  useEffect(() => {
    if (active) setOpen(true);
  }, [active]);
  return (
    <Collapsible.Root
      open={open}
      onOpenChange={setOpen}
      className={styles.folder}
    >
      <div className={styles.folderRow}>
        <Collapsible.Trigger className={styles.folderTrigger}>
          {open ? <FolderOpenIcon /> : <FolderIcon />}
          <span>{folder.name}</span>
        </Collapsible.Trigger>
        {onProjectAction && (
          <RowMenu
            label={t("Project options for {{name}}", { name: folder.name })}
            rename={() => onProjectAction("rename")}
            remove={() => onProjectAction("delete")}
          />
        )}
      </div>
      <div className={styles.folderSlide} data-open={open}>
        <Collapsible.Content
          forceMount
          inert={!open}
          aria-hidden={!open}
          className={styles.folderClip}
        >
          <div className={styles.children}>
            {folder.items.map((item) => (
              <div key={item.to}>
                <div className={styles.canvasRow}>
                  <Link
                    to={item.to}
                    onClick={close}
                    aria-current={item.to === current ? "page" : undefined}
                  >
                    {personal ? <HashIcon /> : <ChatDotsIcon />}
                    <span>{item.label}</span>
                  </Link>
                  {item.canvasId && onRemove && (
                    <RowMenu
                      label={t("More actions for {{name}}", {
                        name: item.label,
                      })}
                      remove={() => onRemove(item)}
                    />
                  )}
                </div>
                {personal &&
                  (item.chat ? (
                    <Link
                      className={styles.thread}
                      to={item.chat}
                      onClick={close}
                    >
                      <ChatDotsIcon />
                      {t("Open conversation")}
                    </Link>
                  ) : (
                    <small>{t("No conversations yet")}</small>
                  ))}
              </div>
            ))}
          </div>
        </Collapsible.Content>
      </div>
    </Collapsible.Root>
  );
}

function RowMenu({
  label,
  rename,
  remove,
}: {
  label: string;
  rename?: () => void;
  remove: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Menu.Root>
      <Menu.Trigger className={styles.canvasMore} aria-label={label}>
        <DotsThreeVerticalIcon weight="bold" size={16} />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content
          className={styles.popup + " " + styles.rowMenu}
          side="right"
          align="start"
          sideOffset={6}
          collisionPadding={8}
        >
          {rename && (
            <>
              <Menu.Item onSelect={rename}>
                <NotePencilIcon />
                {t("Rename")}
              </Menu.Item>
              <Menu.Separator />
            </>
          )}
          <Menu.Item className={styles.deleteItem} onSelect={remove}>
            <TrashIcon />
            {t("Delete")}
          </Menu.Item>
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}
