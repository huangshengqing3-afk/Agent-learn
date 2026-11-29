import {
  lazy,
  Suspense,
  useCallback,
  useLayoutEffect,
  useRef,
  useMemo,
  useEffect,
  useState,
} from "react";
import { flushSync } from "react-dom";
import {
  useLocation,
  useNavigate,
  useNavigationType,
  useSearchParams,
} from "react-router";
import { useTranslation } from "react-i18next";
import { useWorkspace } from "../../layout/workspace";
import { ProjectConversation } from "./project-conversation";
import { ProjectGallery } from "./project-gallery";
import { projectLimit } from "./project-scene";
import { WorkflowRun, type Outcome } from "./workflow-run";
import { finishOperation } from "./workflow-model";
import { StarField } from "./star-field";
import { useProjectSettings } from "./project-settings";
import { galleryProjects, type StudioProject } from "./studio-projects";
import { useAuth } from "../../auth/context";
import { ErrorNotice, Loading } from "../../shared/feedback";
import {
  createCanvas,
  canvasKey,
  localCanvases,
  galleryChanged,
} from "./canvas-model";
import { canAnimateFolder, transitionFolderPhotos } from "./folder-transition";
import styles from "./home.module.css";

type OpenProject = (project: StudioProject, button: HTMLButtonElement) => void;
type ReturnScene = { id: string; project?: string; landedAt?: string };
type Entry = { id: string; button: HTMLButtonElement; location: string };
const CanvasPage = lazy(() => import("./canvas-page"));

export function MainPage() {
  const [search] = useSearchParams();
  const canvasId = search.get("canvas");
  const { workspace, basePath, can } = useWorkspace();
  const showAllPresets = !can("run");
  const user = useAuth().data?.user.value.id;
  const settings = useProjectSettings(workspace.id, user);
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const [entry, setEntry] = useState<Entry | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const navigationType = useNavigationType();
  const gallery = useRef<HTMLDivElement>(null);
  const [returnScene, setReturnScene] = useState<ReturnScene | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const pending = entry?.location === location.key ? entry : null;
  const openCanvas = useCallback(
    (id: string) => {
      void navigate(basePath + "/home?canvas=" + encodeURIComponent(id));
    },
    [navigate, basePath],
  );
  const openProject: OpenProject = (project, button) => {
    if (pending) return;
    setError(null);
    try {
      if (!user) throw new Error(t("Sign in to create a canvas"));
      let board = localCanvases(workspace.id, user).find((doc) =>
        project.canvasId
          ? doc.id === project.canvasId
          : doc.project === project.title,
      );
      if (!board) {
        board = createCanvas(t(project.brief), project.title);
        localStorage.setItem(
          canvasKey(workspace.id, user, board.id),
          JSON.stringify(board),
        );
      }
      if (!canAnimateFolder()) {
        openCanvas(board.id);
        return;
      }
      setRevealed(false);
      setEntry({ id: board.id, button, location: location.key });
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause
          : new Error(t("Canvas changes could not be saved")),
      );
    }
  };
  useLayoutEffect(() => {
    if (!pending || !stage.current) return;
    return transitionFolderPhotos(
      pending.button,
      stage.current,
      () => {
        flushSync(() => setRevealed(true));
        openCanvas(pending.id);
      },
      "enter",
    );
  }, [pending, openCanvas]);
  useLayoutEffect(() => {
    if (entry && !pending) setEntry(null);
  }, [entry, pending]);
  // Remember the board even on refresh or a direct canvas link. The return
  // transition also runs on history traversal, without intercepting navigation.
  useLayoutEffect(() => {
    if (!canvasId) return;
    let project: string | undefined;
    try {
      project = JSON.parse(
        localStorage.getItem(canvasKey(workspace.id, user ?? "", canvasId)) ??
          "null",
      )?.project;
    } catch {
      /* A missing board can still fade back to the gallery. */
    }
    setReturnScene({ id: canvasId, project });
  }, [canvasId, workspace.id, user]);

  const returning = !canvasId && returnScene !== null && !returnScene.landedAt;
  const restore = returning || returnScene?.landedAt === location.key;
  const requestedBlank = search.get("new") === "1";
  const title =
    search.get("project") ??
    (restore && (!requestedBlank || navigationType === "POP")
      ? returnScene?.project
      : undefined);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const refresh = () => setRevision((n) => n + 1);
    window.addEventListener(galleryChanged, refresh);
    const sync = (e: StorageEvent) => {
      if (!e.key || e.key.startsWith('["a13n.canvas.v1"')) refresh();
    };
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(galleryChanged, refresh);
      window.removeEventListener("storage", sync);
    };
  }, []);
  const returnId =
    restore && (!requestedBlank || navigationType === "POP")
      ? returnScene?.id
      : undefined;
  const boards = useMemo(
    () => (user ? localCanvases(workspace.id, user) : []),
    [workspace.id, user, revision, location.key],
  );
  const finishBackground = useCallback(
    (boardId: string, nodeId: string, result: Outcome) => {
      if (!user) return;
      const key = canvasKey(workspace.id, user, boardId);
      const raw = localStorage.getItem(key);
      if (!raw) return;
      const board = JSON.parse(raw);
      const next = finishOperation(
        board,
        nodeId,
        result.assets,
        result.state,
        result.message,
      );
      if (next !== board) {
        localStorage.setItem(
          key,
          JSON.stringify({ ...next, editedAt: Date.now() }),
        );
        window.dispatchEvent(new Event(galleryChanged));
      }
    },
    [user, workspace.id],
  );
  const catalog = useMemo(() => {
    const all = galleryProjects(boards, title, showAllPresets)
      .filter((p) => settings.get(p.title) !== null)
      .map((p) => ({ ...p, displayName: settings.get(p.title) ?? undefined }));
    const capacity = showAllPresets ? projectLimit : projectLimit - 1;
    if (all.length <= capacity) return all;
    // Keep saved projects ahead of unused presets when the ring fills up.
    const preferred = all
      .filter((p) => p.canvasId)
      .concat(all.filter((p) => !p.canvasId));
    const included = new Set(preferred.slice(0, capacity));
    const requested = all.find((p) =>
      title ? p.title === title : returnId && p.canvasId === returnId,
    );
    if (requested && !included.has(requested)) {
      included.delete(preferred[capacity - 1]);
      included.add(requested);
    }
    return all.filter((p) => included.has(p));
  }, [boards, title, settings, showAllPresets, returnId]);
  const match = catalog.findIndex((p) =>
    title ? p.title === title : returnId && p.canvasId === returnId,
  );
  const index = Math.max(0, match);
  const blank = requestedBlank && match < 0;
  useLayoutEffect(() => {
    if (!returning || !stage.current || !gallery.current) return;
    const folder =
      match >= 0
        ? gallery.current.querySelector<HTMLButtonElement>(
            `button[data-project="${match}"]`,
          )
        : null;
    const finish = () =>
      setReturnScene((scene) => scene && { ...scene, landedAt: location.key });
    if (!canAnimateFolder()) {
      finish();
      return;
    }
    return transitionFolderPhotos(
      folder,
      stage.current,
      () => flushSync(finish),
      "return",
    );
  }, [returning, location.key, match]);
  const board = canvasId ?? pending?.id ?? (returning ? returnScene.id : null);
  const staging = !!pending && !revealed && !canvasId;
  return (
    <div
      className={styles.homeRoute}
      data-canvas-open={!!canvasId || (!!pending && revealed) || undefined}
      data-returning={(!pending && !canvasId && restore) || undefined}
    >
      {boards
        .filter((b) => b.id !== board)
        .flatMap((b) =>
          b.nodes.flatMap((n) =>
            n.data.job?.engine === "glm-image" &&
            n.data.job.state === "queued" ? (
              <WorkflowRun
                key={b.id + n.id}
                id={n.id}
                job={n.data.job}
                finish={(id, result) => finishBackground(b.id, id, result)}
              />
            ) : (
              []
            ),
          ),
        )}
      {!canvasId && (!pending || !revealed) && (
        <div
          ref={gallery}
          className={styles.canvasStage}
          data-staging={returning || undefined}
          inert={returning}
          aria-hidden={returning || undefined}
        >
          <StudioHome
            key={search.toString()}
            catalog={catalog}
            index={index}
            blank={blank}
            onOpenProject={openProject}
          />
        </div>
      )}
      {error && !canvasId && (
        <div className={styles.entryError}>
          <ErrorNotice error={error} />
        </div>
      )}
      {board && (
        <div
          ref={stage}
          className={styles.canvasStage}
          data-staging={staging || undefined}
          inert={staging}
          aria-hidden={staging || undefined}
        >
          <Suspense fallback={staging ? null : <Loading page />}>
            <CanvasPage key={board} id={board} />
          </Suspense>
        </div>
      )}
    </div>
  );
}

function StudioHome({
  catalog,
  index,
  blank,
  onOpenProject,
}: {
  catalog: StudioProject[];
  index: number;
  blank: boolean;
  onOpenProject: OpenProject;
}) {
  const { t } = useTranslation();
  const { workspace } = useWorkspace();
  const [project, setProject] = useState<StudioProject | undefined>(
    blank ? undefined : catalog[index],
  );
  return (
    <div className={styles.home}>
      <h1 className="sr-only">{t("Main page")}</h1>
      <StarField />
      <ProjectGallery
        catalog={catalog}
        initialIndex={index}
        blankStart={blank}
        onProjectChange={setProject}
        onOpenProject={onOpenProject}
      />
      <ProjectConversation
        key={workspace.id}
        project={project}
        onBlank={() => setProject(undefined)}
      />
    </div>
  );
}
