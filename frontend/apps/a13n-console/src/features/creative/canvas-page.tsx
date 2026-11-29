import { connectedMaterials } from "./canvas-connected-inputs";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "../../shared/dialogs/shadcn-dialog";
import { downloadBlob } from "../../shared/download";
import {
  snapshotCard,
  besideCard,
  copyCardData,
  readCardData,
  cardClipboardHtml,
  tokenFromCardHtml,
  isCardToken,
  type CardSnapshot,
  type CardAction,
} from "./canvas-card-actions";
import {
  useCallback,
  useContext,
  createContext,
  useEffect,
  useMemo,
  useRef,
  useLayoutEffect,
  useState,
} from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeftIcon,
  ChatCircleIcon,
  LockSimpleIcon,
  LockSimpleOpenIcon,
  BooksIcon,
  PlusIcon,
  SparkleIcon,
  NotePencilIcon,
  TextTIcon,
  XIcon,
} from "@phosphor-icons/react";
import { useAssetDock } from "../../layout/asset-dock";
import { Link, useLocation } from "react-router";
import { useTranslation } from "react-i18next";
import {
  ReactFlow,
  Background,
  BackgroundVariant,
  Controls,
  ControlButton,
  SelectionMode,
  ViewportPortal,
  useKeyPress,
  MiniMap,
  NodeResizeControl,
  Handle,
  Position,
  addEdge,
  applyNodeChanges,
  applyEdgeChanges,
  type NodeProps,
  type ReactFlowInstance,
  type Viewport,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useAuth, useClient } from "../../auth/context";
import { data, uploadAsset } from "../../shared/api";
import { useWorkspace } from "../../layout/workspace";
import { isActiveRun, runPath } from "../conversations/api";
import {
  canvasKey,
  insertCanvasMedia,
  attachCanvasMedia,
  galleryChanged,
  mediaAdded,
  type CanvasDocument,
  type CanvasNode,
} from "./canvas-model";
import { useProjectSettings } from "./project-settings";
import { projects } from "./studio-projects";
import { useProjectImages } from "./project-images";
import {
  AssetMedia,
  assetContent,
  canvasMediaFile,
  mediaKind,
  type Asset,
} from "./asset-media";
import styles from "./canvas.module.css";
import {
  CanvasMenu,
  nodeChoices,
  type CanvasCommand,
  type MenuLocation,
} from "./canvas-menu";
import { useCanvasHistory } from "./canvas-history";
import { alignDrag } from "./canvas-alignment";
import { revealPicture } from "./canvas-viewport";
import { Button } from "a13n-ui";
import { WorkflowDialog } from "./workflow-dialog";
import { readCanvasRun, blockingCanvasRun } from "./canvas-run";
import { WorkflowRun, type Outcome } from "./workflow-run";
import {
  addOperation,
  finishOperation,
  type Recipe,
  type WorkflowJob,
} from "./workflow-model";

import { ImageChips } from "./image-chips";
import type { ReferencePart } from "./image-references";
import { MessageParts } from "./reference-field";
import {
  assetReferences,
  coverReference,
  distinctRefs,
  type ImageReference,
} from "./image-references";
import { CardChatBox } from "./card-chat-box";
import {
  generationType,
  isAnnotation,
  applyNodeReply,
  applyCanvasActions,
  upgradeCanvas,
  canvasAgentContext,
  type CanvasAction,
} from "./canvas-agent";
import {
  finishTurn,
  canvasChatId,
  emptyCardChat,
  type ChatChange,
} from "./card-chat";

type CardContext = {
  displayName: string;
  project?: string;
  images?: Asset[];
  status: string;
  output?: string;
  chat?: string;
  canResize: boolean;
  canRun: boolean;
  openWorkflow: (id: string, recipe?: Recipe, photoId?: string) => void;
  chooseMedia: (id: string, medium: "image" | "video" | "audio") => void;
  sizeMedia: (id: string, width: number, height: number) => void;
  remove: (id: string) => void;
  edit: (id: string, text: string) => void;
};
const Cards = createContext<CardContext | null>(null);
const initialMediaBounds = { width: 560, height: 420 };
const mediaCorners = [
  "top-left",
  "top-right",
  "bottom-left",
  "bottom-right",
] as const;
const ports = Array.from({ length: 17 }, (_, i) => i);
function CanvasCardBody({ id, data, selected, width }: NodeProps<CanvasNode>) {
  const { t } = useTranslation();
  const ctx = useContext(Cards)!;
  const project = projects.find(
    (p) => p.title === (data.projectTitle ?? ctx.project),
  );
  const photos = data.projectTitle ? undefined : ctx.images;
  const { kind } = data;
  const hasPhotos =
    kind === "project" && Boolean(photos?.length || project?.cover);
  const projectLabel = data.projectTitle
    ? t(data.projectTitle)
    : ctx.displayName;
  const title =
    kind === "comment"
      ? data.feedback
        ? "Report a problem"
        : "Comment"
      : kind === "text"
        ? "Text"
        : kind === "agent"
          ? "Agent"
          : kind === "brief"
            ? "Text"
            : "Note";
  const Icon =
    kind === "comment"
      ? ChatCircleIcon
      : kind === "text"
        ? TextTIcon
        : kind === "agent"
          ? SparkleIcon
          : kind === "brief"
            ? TextTIcon
            : NotePencilIcon;
  function repaint(e: React.MouseEvent, photoId?: string) {
    if (!ctx.canRun) return;
    e.stopPropagation();
    ctx.openWorkflow(
      id,
      { mode: "mask", model: "", ratio: "original", prompt: "" },
      photoId,
    );
  }
  const photoControls = selected && (hasPhotos || kind === "media") && (
    <>
      {ctx.canRun && (
        <div className={styles.mediaWorkflow + " nodrag nopan"}>
          <Button
            variant="outline"
            size="xs"
            onClick={() => ctx.openWorkflow(id, data.recipe)}
          >
            {t("Creative workflow")}
          </Button>
        </div>
      )}
      {ctx.canResize &&
        mediaCorners.map((position) => (
          <NodeResizeControl
            key={position}
            position={position}
            className={styles.resizeCorner}
            keepAspectRatio
            minWidth={32}
            minHeight={16}
          />
        ))}
      {kind === "media" && ctx.canResize && (
        <button
          type="button"
          className={`${styles.removeMedia} nodrag nopan`}
          aria-label={t("Remove from canvas")}
          title={t("Remove from canvas")}
          onClick={() => ctx.remove(id)}
        >
          <XIcon size={14} />
        </button>
      )}
    </>
  );
  if (kind === "media" && !data.asset && data.medium) {
    const choice = nodeChoices.find((item) => item.id === data.medium)!;
    return (
      <article
        className={styles.card}
        data-selected={selected}
        data-kind="placeholder"
      >
        <header>
          <choice.Icon size={16} />
          <strong>{t(choice.label)}</strong>
        </header>
        {data.text && <p className={styles.output}>{data.text}</p>}
        <Button
          className="nodrag mt-4"
          size="sm"
          variant="outline"
          disabled={!ctx.canResize}
          onClick={() => ctx.chooseMedia(id, data.medium!)}
        >
          {t("Choose file")}
        </Button>
        <Handle type="target" position={Position.Left} id="in-8" />
        <Handle type="source" position={Position.Right} id="out-8" />
      </article>
    );
  }
  if (kind === "media" && data.asset && mediaKind(data.asset) === "audio") {
    return (
      <article
        className={styles.card}
        data-kind="audio"
        data-selected={selected}
      >
        <header>
          <strong>{data.asset.name}</strong>
        </header>
        <div className="nodrag nopan">
          <AssetMedia asset={data.asset} full />
        </div>
        <Handle type="target" position={Position.Left} id="in-8" />
        <Handle type="source" position={Position.Right} id="out-8" />
      </article>
    );
  }
  if (kind === "media" && data.asset) {
    const asset = data.asset;
    const video = mediaKind(asset) === "video";
    return (
      <article
        className={styles.card}
        data-kind="media"
        data-selected={selected}
        data-has-photos
        data-canvas-photo={asset.id}
        aria-label={asset.name}
        onDoubleClick={video ? undefined : (e) => repaint(e)}
      >
        <div
          className={selected && video ? "nodrag nopan" : undefined}
          onLoadCapture={(e) => {
            const image = e.target;
            if (image instanceof HTMLImageElement)
              ctx.sizeMedia(id, image.naturalWidth, image.naturalHeight);
          }}
          onLoadedMetadataCapture={(e) => {
            const player = e.target;
            if (player instanceof HTMLVideoElement)
              ctx.sizeMedia(id, player.videoWidth, player.videoHeight);
          }}
        >
          <AssetMedia
            asset={asset}
            full={selected || !video}
            videoPreview={video}
          />
        </div>
        <Handle type="source" position={Position.Right} id="out-8" />
        <Handle type="target" position={Position.Left} id="in-8" />
        {photoControls}
      </article>
    );
  }
  if (kind === "operation" && data.job) {
    const job = data.job;
    return (
      <article className={styles.card} data-selected={selected}>
        <header>
          <SparkleIcon size={16} />
          <strong>
            {t(
              nodeChoices.find((c) => c.id === generationType({ data }))!.label,
            )}
          </strong>
        </header>
        <p className={styles.output} data-scroll-content>
          {job.prompt}
        </p>
        <small>
          {t(
            job.state === "queued"
              ? job.engine
                ? "Generating image"
                : "Awaiting result"
              : job.state === "done"
                ? "Completed"
                : "Failed",
          )}{" "}
          · {job.ratio === "original" ? t("Use source ratio") : job.ratio}
        </small>
        {job.message && (
          <p className={styles.output} data-scroll-content role="status">
            {t(job.message)}
          </p>
        )}
        <details className="nodrag text-xs mt-2">
          <summary>{t("Generation parameters")}</summary>
          <p>
            {job.model}
            {job.agentModel && " · " + job.agentModel}
            {job.mode !== "agent" && " · Seed " + job.seed}
          </p>
        </details>
        {ctx.canRun && !job.engine && (
          <Button
            className="nodrag mt-2"
            size="xs"
            variant="outline"
            onClick={() =>
              ctx.openWorkflow(
                job.mode === "agent" ? "agent" : (job.sourceIds[0] ?? "agent"),
                job,
              )
            }
          >
            {t("Reuse settings")}
          </Button>
        )}
        <Handle type="target" position={Position.Left} id="in-8" />
        <Handle type="source" position={Position.Right} id="out-8" />
      </article>
    );
  }
  return (
    <article
      className={styles.card}
      data-kind={kind}
      data-selected={selected}
      data-has-photos={hasPhotos || undefined}
      style={hasPhotos && width ? { width } : undefined}
      aria-label={hasPhotos ? projectLabel : undefined}
    >
      {kind === "project" ? (
        <>
          {photos?.length ? (
            <div
              className={styles.photos}
              data-count={Math.min(photos.length, 3)}
            >
              {photos.slice(0, 3).map((asset) => (
                <span
                  key={asset.id}
                  data-canvas-photo={asset.id}
                  onDoubleClick={(e) => repaint(e, asset.id)}
                >
                  <AssetMedia asset={asset} />
                </span>
              ))}
            </div>
          ) : (
            project && (
              <span data-canvas-photo="cover" onDoubleClick={(e) => repaint(e)}>
                <img src={project.cover} alt={projectLabel} draggable={false} />
              </span>
            )
          )}
          {!hasPhotos && <strong>{projectLabel}</strong>}
          <Handle type="source" position={Position.Right} id="out" />
          {photoControls}
        </>
      ) : (
        <>
          <header>
            <Icon size={16} />
            <strong>{t(title)}</strong>
          </header>
          {kind === "brief" && (
            <p className={styles.brief}>
              {data.content ? (
                <MessageParts
                  content={data.content}
                  images={data.images ?? []}
                />
              ) : (
                <>
                  <ImageChips images={data.images ?? []} />
                  {data.text}
                </>
              )}
            </p>
          )}
          {(kind === "note" || kind === "text" || kind === "comment") && (
            <textarea
              readOnly={!ctx.canResize}
              className="nodrag nopan nokey"
              data-scroll-content
              aria-label={t(title)}
              placeholder={t(
                data.feedback
                  ? "Describe the issue on this canvas…"
                  : kind === "comment"
                    ? "Write a comment…"
                    : kind === "text"
                      ? "Write text…"
                      : "Write a note…",
              )}
              value={data.text}
              onChange={(e) => ctx.edit(id, e.target.value)}
            />
          )}
          {data.feedback && (
            <a
              className="nodrag nopan"
              href="https://github.com/converge-ai-labs/agent-foundation/issues/new"
              target="_blank"
              rel="noreferrer"
            >
              {t("Open project issue tracker")} ↗
            </a>
          )}
          {kind === "agent" && (
            <>
              <p role="status">{t(ctx.status)}</p>
              {ctx.canRun && (
                <Button
                  size="xs"
                  variant="outline"
                  className="nodrag mt-2"
                  onClick={() => ctx.openWorkflow(id)}
                >
                  {t("Creative workflow")}
                </Button>
              )}
              {ctx.output && (
                <p className={styles.output} data-scroll-content>
                  {ctx.output}
                </p>
              )}
              {ctx.chat && (
                <Link className="nodrag" to={ctx.chat}>
                  {t("Open conversation")} ↗
                </Link>
              )}
            </>
          )}
          {!isAnnotation({ data }) &&
            (id === kind ? ports : [8]).map((i) => (
              <span key={i}>
                <Handle
                  type="target"
                  position={Position.Left}
                  id={`in-${i}`}
                  style={{ top: `${10 + i * 5}%` }}
                />
                <Handle
                  type="source"
                  position={Position.Right}
                  id={`out-${i}`}
                  style={{ top: `${10 + i * 5}%` }}
                />
              </span>
            ))}
        </>
      )}
    </article>
  );
}
const nodeTypes = { card: CanvasCardBody };

export default function CanvasPage({ id }: { id: string }) {
  const { workspace, basePath } = useWorkspace();
  const user = useAuth().data?.user.value.id;
  const key = canvasKey(workspace.id, user ?? "", id);
  return <StoredCanvas key={key} storageKey={key} basePath={basePath} />;
}

function StoredCanvas({
  storageKey,
  basePath,
}: {
  storageKey: string;
  basePath: string;
}) {
  const assetDock = useAssetDock();
  const { t } = useTranslation();
  const { workspace, can } = useWorkspace();
  const user = useAuth().data?.user.value.id;
  const settings = useProjectSettings(workspace.id, user);
  const client = useClient();
  const { doc, setDoc, dispatch, past, future } = useCanvasHistory(() => {
    try {
      const value = JSON.parse(localStorage.getItem(storageKey) ?? "null");
      return value && Array.isArray(value.nodes) && Array.isArray(value.edges)
        ? upgradeCanvas(value)
        : null;
    } catch {
      return null;
    }
  });
  const updateChat = useCallback(
    (cardId: string, change: ChatChange) => {
      setDoc((d) => {
        if (
          !d ||
          (cardId !== canvasChatId && !d.nodes.some((n) => n.id === cardId))
        )
          return d;
        const current =
          d.cardChats?.[cardId] ??
          (cardId === canvasChatId && d.thread
            ? {
                ...emptyCardChat,
                threadId: d.thread.threadId,
                sessionId: d.thread.sessionId,
              }
            : emptyCardChat);
        const updated = change(current);
        return updated === current
          ? d
          : {
              ...d,
              editedAt: Date.now(),
              cardChats: { ...d.cardChats, [cardId]: updated },
            };
      });
    },
    [setDoc],
  );
  const completeChat = useCallback(
    (
      id: string,
      turn: string,
      reply: string,
      asset?: Asset,
      actions?: CanvasAction[],
    ) => {
      setDoc((d) => {
        const chat = d?.cardChats?.[id];
        if (!d || !chat || chat.pending?.id !== turn) return d;
        const updated =
          id === canvasChatId
            ? applyCanvasActions(d, actions ?? [], turn)
            : applyNodeReply(d, id, reply, asset);
        return {
          ...updated,
          editedAt: Date.now(),
          cardChats: {
            ...d.cardChats,
            [id]: finishTurn(chat, turn, { reply }),
          },
        };
      }, true);
    },
    [setDoc],
  );
  const [flow, setFlow] = useState<ReactFlowInstance<CanvasNode> | null>(null);
  const [locked, setLocked] = useState(false);
  const [chatCardId, selectChat] = useState<string | undefined>(canvasChatId);
  const [visitedChats, setVisitedChats] = useState<string[]>([]);
  function setChatCardId(id?: string) {
    if (id && id !== canvasChatId)
      setVisitedChats((previous) =>
        previous.includes(id) ? previous : [...previous, id],
      );
    selectChat(id);
  }
  const [canvasPick, setCanvasPick] = useState<{
    refs: ImageReference[];
    apply: (refs: ImageReference[]) => void;
  } | null>(null);
  const editable = can("write") && !locked;
  const hand = useKeyPress("Space", {
    actInsideInputWithModifier: false,
    preventDefault: false,
  });
  const [menu, setMenu] = useState<MenuLocation | null>(null);
  const [shareFile, setShareFile] = useState<File | null>(null);
  const [briefEditor, setBriefEditor] = useState<{
    id: string;
    parts: ReferencePart[];
    images: Asset[];
  } | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const destination = useRef<{
    point: { x: number; y: number };
    id?: string;
    medium?: "image" | "video" | "audio";
    expected?: string;
  } | null>(null);
  const pointer = useRef<{ x: number; y: number } | null>(null);
  const gestureId = useRef(0);
  const dragging = useRef(false);
  const [guides, setGuides] = useState<ReturnType<typeof alignDrag>["guides"]>(
    [],
  );
  const pane = useRef<HTMLElement>(null);
  // XYFlow handles secondary drags on the pane. Draggable cards and the
  // group selection have its nopan class, so own that gesture on those surfaces.
  const cardPan = useRef<{
    pointer: number;
    x: number;
    y: number;
    start: Viewport;
    moved: boolean;
    cardId?: string;
    photoId?: string;
  } | null>(null);
  function endCardPan() {
    const gesture = cardPan.current;
    cardPan.current = null;
    if (gesture?.moved && flow) {
      const viewport = flow.getViewport();
      setDoc((d) => d && { ...d, viewport, lastMovedPicture: null });
    }
  }

  const initialBoard = useRef(doc).current;
  async function initializeFlow(instance: ReactFlowInstance<CanvasNode>) {
    const saved = initialBoard?.viewport;
    const picture = initialBoard?.nodes.find(
      (node) =>
        (initialBoard.lastMovedPicture === undefined
          ? node.selected
          : node.id === initialBoard.lastMovedPicture) &&
        (node.data.kind === "media" || node.data.kind === "project"),
    );
    if (saved && picture && pane.current) {
      const bounds = instance.getNodesBounds([picture.id]);
      const restored = revealPicture(
        saved,
        bounds,
        pane.current.getBoundingClientRect(),
      );
      if (
        restored.x !== saved.x ||
        restored.y !== saved.y ||
        restored.zoom !== saved.zoom
      )
        await instance.setViewport(restored);
    }
    setFlow(instance);
  }
  const location = useLocation();
  const [editor, setEditor] = useState<{
    anchor: string;
    photoId?: string;
    preset?: Recipe;
  } | null>(() =>
    doc?.recipe && new URLSearchParams(location.search).has("workflow")
      ? { anchor: "agent", preset: doc.recipe }
      : null,
  );
  const searchNode =
    location.state?.searchNode ??
    initialBoard?.nodes.findLast(
      (node) =>
        node.data.job?.engine === "glm-image" &&
        node.data.job.state === "queued",
    )?.id;
  const taskNode = doc?.nodes.find((node) => node.id === searchNode);
  const imageResult =
    taskNode?.data.job?.engine === "glm-image"
      ? doc?.nodes.find(
          (node) =>
            node.data.asset &&
            node.id === searchNode + "-" + node.data.asset.id,
        )
      : undefined;
  const focused = useRef("");
  const userMovedView = useRef(false);
  useEffect(() => {
    if (!flow || !taskNode?.measured?.width || !taskNode.measured.height)
      return;
    if (
      userMovedView.current ||
      (imageResult && (!imageResult.width || !imageResult.height))
    )
      return;
    const key = location.key + (imageResult?.id ?? taskNode.id);
    if (focused.current === key) return;
    focused.current = key;
    const duration = window.matchMedia("(prefers-reduced-motion: reduce)")
      .matches
      ? 0
      : 200;
    if (imageResult) {
      const x = Math.min(taskNode.position.x, imageResult.position.x);
      const y = Math.min(taskNode.position.y, imageResult.position.y);
      void flow.fitBounds(
        {
          x,
          y,
          width:
            Math.max(
              taskNode.position.x + taskNode.measured.width,
              imageResult.position.x + imageResult.width!,
            ) - x,
          height:
            Math.max(
              taskNode.position.y + taskNode.measured.height,
              imageResult.position.y + imageResult.height!,
            ) - y,
        },
        { padding: 0.2, duration },
      );
    } else {
      void flow.fitView({
        nodes: [{ id: taskNode.id }],
        padding: 0.2,
        maxZoom: 1.15,
        duration,
      });
    }
  }, [flow, taskNode, imageResult, location.key]);
  const [saveError, setSaveError] = useState(false);
  const [dropHover, setDropHover] = useState(false);
  const [uploads, setUploads] = useState(0);
  const [dropError, setDropError] = useState("");
  const cache = useQueryClient();
  const previousMembers = useRef("");
  useLayoutEffect(() => {
    const receive = (event: Event) => {
      const { key, node, fill, expected } = (
        event as CustomEvent<{
          key: string;
          node: CanvasNode;
          fill: boolean;
          expected?: string;
        }>
      ).detail;
      if (key === storageKey)
        setDoc((d) => {
          if (!d) return d;
          const nodes = insertCanvasMedia(d.nodes, node, fill, expected);
          return nodes === d.nodes ? d : { ...d, editedAt: Date.now(), nodes };
        }, true);
    };
    window.addEventListener(mediaAdded, receive);
    return () => window.removeEventListener(mediaAdded, receive);
  }, [storageKey]);
  async function dropFiles(
    files: File[],
    point: { x: number; y: number },
    slot?: { id?: string; medium?: string; expected?: string },
  ) {
    setDropError("");
    const accepted = files
      .flatMap(canvasMediaFile)
      .filter(
        (file) => !slot?.medium || file.type.startsWith(slot.medium + "/"),
      );
    if (accepted.length !== files.length)
      setDropError(t("Drop image, video or audio files here"));
    const addedAt = Date.now();
    setUploads((n) => n + accepted.length);
    for (const [i, file] of accepted.entries()) {
      try {
        const id = crypto.randomUUID();
        const asset = await uploadAsset(client, workspace.id, file, id);
        cache.setQueryData(
          ["asset-media", workspace.id, asset.id, asset.version],
          file,
        );
        attachCanvasMedia(
          storageKey,
          {
            id: slot?.id ?? id,
            ...(file.type.startsWith("audio/") ? { width: 320 } : {}),
            type: "card",
            position: {
              x: point.x + (i % 3) * (initialMediaBounds.width + 24),
              y: point.y + Math.floor(i / 3) * (initialMediaBounds.height + 24),
            },
            data: { kind: "media", text: "", asset, addedAt, batchIndex: i },
          },
          !!slot?.id,
          slot?.expected,
        );
      } catch (error) {
        setDropError(
          file.name +
            " · " +
            (error instanceof Error ? error.message : t("Upload failed")),
        );
      } finally {
        setUploads((n) => n - 1);
      }
    }
    if (accepted.length)
      void cache.invalidateQueries({
        queryKey: ["workspace-assets", workspace.id],
      });
  }
  useEffect(() => {
    if (!doc || doc.nodes.some((n) => n.dragging || n.resizing)) return;
    try {
      // An open tab must not recreate a canvas deleted from the sidebar.
      if (localStorage.getItem(storageKey) === null) return;
      localStorage.setItem(storageKey, JSON.stringify(doc));
      setSaveError(false);
      const members = doc.nodes
        .filter((n) => n.data.kind === "media" || n.data.kind === "project")
        .map((n) => n.id + ":" + (n.data.asset?.id ?? ""))
        .join(",");
      if (members !== previousMembers.current) {
        previousMembers.current = members;
        window.dispatchEvent(new Event(galleryChanged));
      }
    } catch {
      setSaveError(true);
    }
  }, [doc, storageKey]);
  const images = useProjectImages();
  const thread = doc?.thread;
  const entry = useQuery({
    queryKey: ["canvas-inbox", workspace.id, thread?.threadId, thread?.entryId],
    enabled: !!thread?.entryId && !thread.runId,
    queryFn: ({ signal }) =>
      client
        .workspace(workspace.id)
        .GET("/api/v1/threads/{thread_id}/inbox/{entry_id}", {
          params: {
            path: { thread_id: thread!.threadId, entry_id: thread!.entryId! },
          },
          signal,
        })
        .then(data),
    refetchInterval: (q) =>
      !q.state.data || q.state.data.status === "pending" ? 1600 : false,
  });
  const runId = thread?.runId ?? entry.data?.assigned_run_id;
  const run = useQuery({
    queryKey: [
      "canvas-agent-result",
      workspace.id,
      thread?.threadId,
      runId ?? thread?.entryId,
    ],
    queryFn: async ({ signal }) =>
      runId
        ? readCanvasRun(client, workspace.id, runId, signal)
        : ((await blockingCanvasRun(
            client,
            workspace.id,
            thread!.threadId,
            signal,
          )) ?? null),
    enabled: !!runId || entry.data?.status === "pending",
    refetchInterval: (q) =>
      !q.state.data ||
      isActiveRun(q.state.data.status) ||
      q.state.data.status === "waiting"
        ? 1600
        : false,
  });
  const generating = !run.isError && isActiveRun(run.data?.status);
  const status =
    run.isError || entry.isError
      ? "Run status unavailable"
      : run.data?.status
        ? `state.${run.data.status}`
        : runId
          ? "Loading"
          : entry.data?.status === "failed"
            ? "Failed"
            : entry.data?.status === "withdrawn"
              ? "Cancelled"
              : thread
                ? "Queued"
                : "No agent started";
  const edit = useCallback(
    (id: string, text: string, content?: ReferencePart[]) =>
      setDoc(
        (d) =>
          d && {
            ...d,
            editedAt: Date.now(),
            nodes: d.nodes.map((n) =>
              n.id === id ? { ...n, data: { ...n.data, text, content } } : n,
            ),
          },
        "text-" + id + "-" + gestureId.current,
      ),
    [],
  );
  const [latestOutput, setLatestOutput] = useState<string[]>([]);
  const finish = useCallback((id: string, result: Outcome) => {
    setDoc(
      (d) =>
        d && {
          ...finishOperation(
            d,
            id,
            result.assets,
            result.state,
            result.message,
          ),
          editedAt: Date.now(),
        },
    );
    if (result.assets.length)
      setLatestOutput(result.assets.map((asset) => id + "-" + asset.id));
  }, []);
  const accept = useCallback(
    (job: WorkflowJob, anchor: string) => {
      const id = crypto.randomUUID();
      // Commit the receipt before navigation so reopening the board resumes the job.
      const saved = localStorage.getItem(storageKey);
      if (!saved) throw new Error(t("Canvas unavailable in this browser"));
      localStorage.setItem(
        storageKey,
        JSON.stringify({
          ...addOperation(JSON.parse(saved), id, job, anchor),
          editedAt: Date.now(),
        }),
      );
      setDoc(
        (d) =>
          d && { ...addOperation(d, id, job, anchor), editedAt: Date.now() },
      );
    },
    [storageKey, t],
  );
  const sizeMedia = useCallback((id: string, width: number, height: number) => {
    if (!width || !height) return;
    const scale = Math.min(
      1,
      initialMediaBounds.width / width,
      initialMediaBounds.height / height,
    );
    setDoc((current) => {
      const node = current?.nodes.find((n) => n.id === id);
      if (!current || !node || (node.width && node.height)) return current;
      return {
        ...current,
        nodes: current.nodes.map((n) =>
          n === node
            ? { ...n, width: width * scale, height: height * scale }
            : n,
        ),
      };
    });
  }, []);
  const edges = useMemo(
    () =>
      doc?.edges.map((e) =>
        e.id === "generation"
          ? {
              ...e,
              animated: generating,
              style: {
                stroke: "#222226",
                strokeWidth: 1.6,
                strokeDasharray: generating ? "5 5" : undefined,
              },
            }
          : e,
      ),
    [doc?.edges, generating],
  );
  const chat =
    thread &&
    ((run.data?.id ?? runId)
      ? runPath(
          basePath,
          {
            session_id: thread.sessionId,
            thread_id: thread.threadId,
            run_id: run.data?.id ?? runId!,
          },
          "chat",
        )
      : `${basePath}/sessions/${thread.sessionId}/threads/${thread.threadId}?view=chat`);
  function center() {
    const rect = pane.current!.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  }
  function pickFile(
    point: { x: number; y: number },
    id?: string,
    medium?: "image" | "video" | "audio",
    expected?: string,
  ) {
    if (!editable || !picker.current) return;
    destination.current = { point, id, medium, expected };
    picker.current.accept = medium ? medium + "/*" : "image/*,video/*,audio/*";
    picker.current.multiple = !id;
    picker.current.value = "";
    picker.current.click();
  }
  function revealComposer(element: Element | null | undefined) {
    const card = element?.getBoundingClientRect();
    const bounds = pane.current?.getBoundingClientRect();
    if (flow && card && bounds && bounds.width && bounds.height) {
      const halfWidth = Math.min(200, bounds.width * 0.38);
      const middle = card.left + card.width / 2;
      const x =
        Math.max(bounds.left + halfWidth + 8 - middle, 0) +
        Math.min(bounds.right - halfWidth - 8 - middle, 0);
      const y = Math.min(
        0,
        bounds.bottom - card.bottom - Math.min(240, bounds.height * 0.4) - 14,
      );
      if (x || y) {
        const viewport = flow.getViewport();
        void flow.setViewport(
          { ...viewport, x: viewport.x + x, y: viewport.y + y },
          {
            duration: window.matchMedia("(prefers-reduced-motion: reduce)")
              .matches
              ? 0
              : 160,
          },
        );
      }
    }
  }
  function addCard(
    kind: "text" | "comment" | "media",
    point: { x: number; y: number },
    text = "",
    medium?: "image" | "video" | "audio",
    source?: string,
    feedback = false,
    wire?: MenuLocation["wire"],
  ) {
    const id = crypto.randomUUID();
    setDoc(
      (d) =>
        !d ||
        (wire && !d.nodes.some((n) => n.id === wire.source && !isAnnotation(n)))
          ? d
          : {
              ...d,
              editedAt: Date.now(),
              nodes: [
                ...d.nodes.map((n) =>
                  n.selected ? { ...n, selected: false } : n,
                ),
                {
                  id,
                  type: "card",
                  selected: true,
                  position: point,
                  data: { kind, text, medium, feedback },
                },
              ],
              edges: wire
                ? [
                    ...d.edges,
                    {
                      id: crypto.randomUUID(),
                      source: wire.source,
                      sourceHandle: wire.handle,
                      target: id,
                      targetHandle: "in-8",
                    },
                  ]
                : d.edges,
            },
      true,
    );
    if (wire) {
      setCanvasPick(null);
      setChatCardId(id);
      requestAnimationFrame(() =>
        revealComposer(pane.current?.querySelector(`[data-id="${id}"]`)),
      );
    } else if (kind !== "media")
      requestAnimationFrame(() => {
        if (source && flow && pane.current) {
          const rect = pane.current.getBoundingClientRect();
          const end = flow.flowToScreenPosition({
            x: point.x + 280,
            y: point.y + 195,
          });
          if (end.x > rect.right || end.y > rect.bottom)
            void flow.fitView({
              nodes: [{ id: source }, { id }],
              maxZoom: flow.getZoom(),
              padding: 0.14,
            });
        }
        pane.current
          ?.querySelector<HTMLTextAreaElement>(`[data-id="${id}"] textarea`)
          ?.focus({ preventScroll: true });
      });
  }
  function pasteCard(card: CardSnapshot, position: { x: number; y: number }) {
    const id = crypto.randomUUID();
    setDoc(
      (d) =>
        d && {
          ...d,
          editedAt: Date.now(),
          nodes: [
            ...d.nodes.map((n) => (n.selected ? { ...n, selected: false } : n)),
            {
              ...card,
              id,
              type: "card",
              position,
              selected: true,
              data: { ...card.data, addedAt: Date.now() },
            },
          ],
        },
      true,
    );
  }
  function pasteText(text: string, point: { x: number; y: number }) {
    const card = readCardData(workspace.id, user, text);
    if (card) pasteCard(card, point);
    else if (!isCardToken(text)) addCard("text", point, text);
    else setDropError(t("This copied card is unavailable in this workspace"));
  }
  function openCardMenu(
    cardId: string,
    x: number,
    y: number,
    photoId?: string,
  ) {
    setDoc(
      (d) =>
        d && {
          ...d,
          nodes: d.nodes.map((n) =>
            !!n.selected === (n.id === cardId)
              ? n
              : { ...n, selected: n.id === cardId },
          ),
          edges: d.edges.map((e) =>
            e.selected ? { ...e, selected: false } : e,
          ),
        },
    );
    setMenu({ x, y, addOnly: false, cardId, photoId });
  }
  function cardContent(n: CanvasNode, photoId?: string) {
    const project = n.data.projectTitle ?? doc?.project;
    const photos =
      n.data.kind === "project" && project && !n.data.projectTitle
        ? images.get(project)
        : undefined;
    const asset =
      n.data.asset ?? photos?.find((a) => a.id === photoId) ?? photos?.[0];
    const cover =
      n.data.kind === "project" && !asset
        ? projects.find((p) => p.title === project)?.cover
        : undefined;
    const text =
      n.data.text ||
      n.data.job?.prompt ||
      (n.data.kind === "agent" ? String(run.data?.output ?? t(status)) : "");
    return { asset, cover, text, project };
  }
  async function actOnCard(
    action: CardAction,
    n: CanvasNode,
    photoId?: string,
  ) {
    if (!editable) return;
    setMenu(null);
    pane.current?.focus({ preventScroll: true });
    const { asset, cover, text, project } = cardContent(n, photoId);
    const beside = besideCard(n, doc?.nodes ?? []);
    try {
      switch (action) {
        case "comment":
        case "report-card":
          addCard(
            "comment",
            beside,
            "",
            undefined,
            n.id,
            action === "report-card",
          );
          return;
        case "duplicate-card":
          pasteCard(snapshotCard(n, project, asset, text), {
            x: n.position.x + 32,
            y: n.position.y + 32,
          });
          return;
        case "copy-card": {
          const token = copyCardData(
            workspace.id,
            user,
            snapshotCard(n, project, asset, text),
          );
          if (
            typeof ClipboardItem !== "undefined" &&
            navigator.clipboard.write
          ) {
            const label = text || asset?.name || project || token;
            const formats: Record<string, Blob> = {
              "text/plain": new Blob([label], { type: "text/plain" }),
              "text/html": new Blob([cardClipboardHtml(token, label)], {
                type: "text/html",
              }),
            };
            if (ClipboardItem.supports?.("web application/x-a13n-card"))
              formats["web application/x-a13n-card"] = new Blob([token], {
                type: "application/x-a13n-card",
              });
            await navigator.clipboard.write([new ClipboardItem(formats)]);
          } else await navigator.clipboard.writeText(token);
          return;
        }
        case "paste":
          await pasteClipboard(beside);
          return;
        case "delete-card":
          gestureId.current++;
          await flow?.deleteElements({ nodes: [{ id: n.id }] });
          return;
        case "edit-card":
          if (n.data.kind === "brief") {
            const images = n.data.images ?? [];
            const parts = n.data.content ?? [
              ...images.map((a) => ({
                type: "asset" as const,
                asset_id: a.id,
              })),
              { type: "text" as const, text: n.data.text },
            ];
            // Keep a writable text segment on both sides of each immutable image reference.
            const editableParts: ReferencePart[] = [];
            for (const part of parts) {
              if (
                part.type === "asset" &&
                editableParts.at(-1)?.type !== "text"
              )
                editableParts.push({ type: "text", text: "" });
              editableParts.push(part);
            }
            if (editableParts.at(-1)?.type !== "text")
              editableParts.push({ type: "text", text: "" });
            setBriefEditor({ id: n.id, parts: editableParts, images });
          } else if (["note", "text", "comment"].includes(n.data.kind))
            pane.current
              ?.querySelector<HTMLTextAreaElement>(
                `[data-id="${CSS.escape(n.id)}"] textarea`,
              )
              ?.focus();
          else if (n.data.kind === "media" && !asset && n.data.medium)
            pickFile(n.position, n.id, n.data.medium);
          else if (n.data.kind === "agent" || n.data.kind === "operation")
            setEditor({
              anchor: n.data.job?.sourceIds[0] ?? n.id,
              preset: n.data.job ?? n.data.recipe,
            });
          else if (asset && mediaKind(asset) !== "image")
            pickFile(
              n.position,
              n.id,
              mediaKind(asset) === "audio" ? "audio" : "video",
              asset.id,
            );
          else
            setEditor({
              anchor: n.id,
              photoId: asset?.id,
              preset: {
                mode: "mask",
                ratio: "original",
                model: "",
                prompt: "",
              },
            });
          return;
        case "save-card":
        case "share-card": {
          let saved = asset;
          if (action === "share-card" || !saved) {
            let file: File;
            if (asset)
              file = new File(
                [await assetContent(client, workspace.id, asset.id)],
                asset.name,
                { type: asset.content_type },
              );
            else if (cover) {
              const response = await fetch(cover);
              if (!response.ok) throw new Error(t("Could not load preview"));
              const blob = await response.blob();
              file = new File([blob], (project || "cover") + ".webp", {
                type: blob.type,
              });
            } else
              file = new File(
                [text],
                (text
                  .trim()
                  .slice(0, 32)
                  .replace(/[^\p{L}\p{N} _-]/gu, "") || "card") + ".txt",
                { type: "text/plain" },
              );
            if (action === "share-card") {
              setShareFile(file);
              return;
            }
            const hash = Array.from(
              new Uint8Array(
                await crypto.subtle.digest("SHA-256", await file.arrayBuffer()),
              ),
              (b) => b.toString(16).padStart(2, "0"),
            ).join("");
            saved = await uploadAsset(
              client,
              workspace.id,
              file,
              "card-" + n.id + "-" + hash,
            );
          }
          await cache.invalidateQueries({
            queryKey: ["workspace-assets", workspace.id],
          });
          if (saved && pane.current)
            assetDock?.revealAsset(saved.name, pane.current);
        }
      }
    } catch (error) {
      setDropError(error instanceof Error ? error.message : t("Action failed"));
    }
  }
  function command(
    action: CanvasCommand,
    at: { x: number; y: number },
    wire?: MenuLocation["wire"],
  ) {
    if (!editable || !flow) return;
    const point = wire?.point ?? flow.screenToFlowPosition(at);
    setMenu(null);
    pane.current?.focus({ preventScroll: true });
    switch (action) {
      case "undo":
      case "redo":
        dispatch({ type: action });
        break;
      case "upload":
        pickFile(point);
        break;
      case "comment":
      case "text":
        addCard(action, point, "", undefined, undefined, false, wire);
        break;
      case "paste":
        void pasteClipboard(point);
        break;
      default:
        addCard("media", point, "", action, undefined, false, wire);
    }
  }
  async function pasteClipboard(point: { x: number; y: number }) {
    try {
      const files: File[] = [];
      let text = "";
      for (const item of await navigator.clipboard.read()) {
        if (item.types.includes("web application/x-a13n-card")) {
          pasteText(
            await (await item.getType("web application/x-a13n-card")).text(),
            point,
          );
          return;
        }
        if (item.types.includes("text/html")) {
          const token = tokenFromCardHtml(
            await (await item.getType("text/html")).text(),
          );
          if (token) {
            pasteText(token, point);
            return;
          }
        }
        const mime = item.types.find((type) =>
          /^(image|video|audio)\//.test(type),
        );
        if (mime)
          files.push(
            new File(
              [await item.getType(mime)],
              "clipboard." + mime.split("/")[1],
              { type: mime },
            ),
          );
        else if (item.types.includes("text/plain"))
          text += await (await item.getType("text/plain")).text();
      }
      if (files.length) await dropFiles(files, point);
      else if (text.trim()) pasteText(text, point);
      else setDropError(t("The clipboard has no supported media or text"));
    } catch {
      setDropError(t("Use the paste shortcut on the canvas"));
    }
  }
  const menuNode = menu?.cardId
    ? doc?.nodes.find((n) => n.id === menu.cardId)
    : undefined;
  const menuContent = menuNode
    ? cardContent(menuNode, menu?.photoId)
    : undefined;
  const canExport = !!(
    menuContent?.asset ||
    menuContent?.cover ||
    menuContent?.text.trim()
  );
  const back = (
    <Link to={`${basePath}/home`} aria-label={t("Main page")}>
      <ArrowLeftIcon size={19} />
    </Link>
  );
  if (!doc)
    return (
      <section className={styles.missing}>
        {back}
        <p>{t("Canvas unavailable in this browser")}</p>
      </section>
    );
  function nodeRefs(n: CanvasNode): ImageReference[] {
    if (n.data.kind === "project") {
      const project = n.data.projectTitle ?? doc?.project;
      const photos =
        (!n.data.projectTitle && project && images.get(project)) || [];
      if (photos.length) return assetReferences(photos);
      const preset = projects.find((p) => p.title === project);
      if (preset)
        return [coverReference(preset.title, preset.cover, t(preset.title))];
    }
    return assetReferences([
      ...(n.data.asset ? [n.data.asset] : []),
      ...(n.data.images ?? []),
    ]);
  }
  const refs = distinctRefs(doc.nodes.flatMap(nodeRefs));
  const chatIds = [
    canvasChatId,
    ...new Set(
      [...visitedChats, ...Object.keys(doc.cardChats ?? {})].filter(
        (key) => key !== canvasChatId && doc.nodes.some((n) => n.id === key),
      ),
    ),
  ];
  function closeChat() {
    setCanvasPick(null);
    setChatCardId(undefined);
  }

  const displayName =
    settings.get(doc.project || "Untitled canvas") ??
    (doc.project ? t(doc.project) : t("Blank project"));
  return (
    <Cards.Provider
      value={{
        canResize: editable,
        canRun: !locked && can("run"),
        openWorkflow: (anchor, preset, photoId) =>
          setEditor({
            anchor,
            photoId,
            preset: preset ?? (anchor === "agent" ? doc.recipe : undefined),
          }),
        chooseMedia: (id, medium) =>
          pickFile(doc.nodes.find((n) => n.id === id)!.position, id, medium),
        sizeMedia,
        project: doc.project,
        displayName,
        images: doc.project ? images.get(doc.project) : undefined,
        remove: (id) =>
          setDoc(
            (d) =>
              d && {
                ...d,
                editedAt: Date.now(),
                nodes: d.nodes.filter((n) => n.id !== id),
                edges: d.edges.filter(
                  (e) => e.source !== id && e.target !== id,
                ),
              },
            true,
          ),
        edit,
        status,
        chat,
        output:
          typeof run.data?.output === "string" ? run.data.output : undefined,
      }}
    >
      <section
        ref={pane}
        className={styles.canvas}
        data-flow-ready={flow?.viewportInitialized || undefined}
        aria-label={t("Project canvas")}
        data-drop-hover={dropHover || undefined}
        data-hand={hand || undefined}
        tabIndex={-1}
        onWheelCapture={(event) => {
          const content = (event.target as Element).closest<HTMLElement>(
            "[data-scroll-content]",
          );
          if (
            !content ||
            event.ctrlKey ||
            event.metaKey ||
            event.shiftKey ||
            Math.abs(event.deltaX) > Math.abs(event.deltaY)
          )
            return;
          const canScroll =
            event.deltaY < 0
              ? content.scrollTop > 0
              : event.deltaY > 0 &&
                content.scrollTop + content.clientHeight <
                  content.scrollHeight - 1;
          // Leave this wheel event to native text scrolling only while it can advance.
          if (canScroll) event.stopPropagation();
        }}
        onDoubleClick={(event) => {
          if (
            editable &&
            !hand &&
            (event.target as Element).matches(".react-flow__pane")
          )
            setMenu({ x: event.clientX, y: event.clientY, addOnly: true });
        }}
        onContextMenuCapture={(event) => {
          if (
            cardPan.current ||
            ((event.target as Element).closest(".react-flow__node") &&
              !(event.target as Element).closest(
                "textarea,input,[contenteditable=true]",
              ))
          )
            event.preventDefault();
        }}
        onPointerMoveCapture={(event) => {
          if ((event.target as Element).closest(".react-flow__pane"))
            pointer.current = { x: event.clientX, y: event.clientY };
          const gesture = cardPan.current;
          if (!flow || !gesture || event.pointerId !== gesture.pointer) return;
          const dx = event.clientX - gesture.x,
            dy = event.clientY - gesture.y;
          if (!gesture.moved && Math.hypot(dx, dy) <= 3) return;
          gesture.moved = true;
          userMovedView.current = true;
          void flow.setViewport({
            ...gesture.start,
            x: gesture.start.x + dx,
            y: gesture.start.y + dy,
          });
        }}
        onLostPointerCapture={(event) => {
          if (event.pointerId === cardPan.current?.pointer) endCardPan();
        }}
        onCopy={(event) => {
          const n = doc.nodes.find((n) => n.selected);
          if (
            !n ||
            (event.target as Element).closest(
              "input,textarea,[contenteditable=true],[role=dialog]",
            ) ||
            window.getSelection()?.toString()
          )
            return;
          const { project, asset, text } = cardContent(n);
          const token = copyCardData(
            workspace.id,
            user,
            snapshotCard(n, project, asset, text),
          );
          const label = text || asset?.name || project || token;
          event.clipboardData.setData("text/plain", label);
          event.clipboardData.setData(
            "text/html",
            cardClipboardHtml(token, label),
          );
          event.clipboardData.setData("application/x-a13n-card", token);
          event.preventDefault();
        }}
        onPointerUpCapture={(event) => {
          const g = cardPan.current;
          if (
            editable &&
            g?.cardId &&
            !g.moved &&
            event.pointerId === g.pointer &&
            event.button === 2
          )
            openCardMenu(g.cardId, g.x, g.y, g.photoId);
        }}
        onPaste={(event) => {
          if (
            !editable ||
            !flow ||
            !(event.target instanceof Element) ||
            event.target.closest(
              "textarea,input,[contenteditable=true],[role=dialog]",
            )
          )
            return;
          const point = flow.screenToFlowPosition(pointer.current ?? center());
          const files = Array.from(event.clipboardData.files);
          const text =
            event.clipboardData.getData("application/x-a13n-card") ||
            tokenFromCardHtml(event.clipboardData.getData("text/html")) ||
            event.clipboardData.getData("text/plain");
          if (!files.length && !text.trim()) return;
          event.preventDefault();
          if (files.length) void dropFiles(files, point);
          else pasteText(text, point);
        }}
        onKeyDown={(event) => {
          if (canvasPick && event.key === "Escape") {
            event.preventDefault();
            setCanvasPick(null);
            return;
          }
          if (
            editable &&
            event.shiftKey &&
            event.key === "F10" &&
            !(event.target as Element).closest(
              "textarea,input,[contenteditable=true]",
            )
          ) {
            event.preventDefault();
            const id = (event.target as Element).closest<HTMLElement>(
              ".react-flow__node",
            )?.dataset.id;
            if (id) {
              const at = center();
              openCardMenu(id, at.x, at.y);
            } else setMenu({ ...center(), addOnly: false });
            return;
          }
          if (
            editable &&
            !event.defaultPrevented &&
            !event.nativeEvent.isComposing &&
            event.nativeEvent.keyCode !== 229 &&
            !event.repeat &&
            !(event.target as Element).closest(
              "textarea,input,select,button,a,[contenteditable=true],[role=dialog],[role=menu]",
            ) &&
            !event.altKey
          ) {
            const key = event.key.toLowerCase();
            const action: CanvasCommand | undefined =
              event.metaKey || event.ctrlKey
                ? key === "z"
                  ? event.shiftKey
                    ? "redo"
                    : "undo"
                  : undefined
                : !event.shiftKey
                  ? (
                      {
                        c: "comment",
                        u: "upload",
                        t: "text",
                        i: "image",
                        v: "video",
                      } as Record<string, CanvasCommand>
                    )[key]
                  : undefined;
            if (
              (event.ctrlKey || event.metaKey) &&
              !event.shiftKey &&
              key === "c" &&
              !window.getSelection()?.toString()
            ) {
              const selected = doc.nodes.find((n) => n.selected);
              if (selected) {
                event.preventDefault();
                void actOnCard("copy-card", selected);
                return;
              }
            }
            if (action === "comment" && doc.nodes.some((n) => n.selected)) {
              event.preventDefault();
              void actOnCard(
                action,
                doc.nodes.find((n) => n.selected)!,
              );
              return;
            }
            if (action) {
              event.preventDefault();
              command(action, pointer.current ?? center());
              return;
            }
          }
          if (
            !editable ||
            !flow ||
            event.defaultPrevented ||
            event.nativeEvent.isComposing ||
            event.nativeEvent.keyCode === 229 ||
            event.metaKey ||
            event.ctrlKey ||
            event.altKey ||
            !["Backspace", "Delete"].includes(event.key) ||
            (event.target as HTMLElement).closest(
              "input, textarea, select, button, a, [contenteditable=true], [role=dialog]",
            )
          )
            return;
          const nodes = doc.nodes.filter((n) => n.selected);
          const edges = doc.edges.filter((e) => e.selected);
          if (!nodes.length && !edges.length) return;
          event.preventDefault();
          gestureId.current++;
          void flow.deleteElements({ nodes, edges });
        }}
        onPointerDownCapture={(event) => {
          gestureId.current++;
          const target = event.target as Element;
          if (
            event.button === 2 &&
            flow &&
            !hand &&
            target.closest(".react-flow__pane .nopan") &&
            !target.closest(
              "textarea:focus, input, select, button, a, [contenteditable=true]",
            )
          ) {
            cardPan.current = {
              pointer: event.pointerId,
              x: event.clientX,
              y: event.clientY,
              start: flow.getViewport(),
              moved: false,
              cardId:
                target.closest<HTMLElement>(".react-flow__node")?.dataset.id,
              photoId: target.closest<HTMLElement>("[data-canvas-photo]")
                ?.dataset.canvasPhoto,
            };
            target.setPointerCapture(event.pointerId);
          }
          if (
            (event.target as HTMLElement).closest(".react-flow__pane") &&
            !(event.target as HTMLElement).closest(
              "button, a, input, select, textarea, [contenteditable=true]",
            )
          )
            event.currentTarget.focus({ preventScroll: true });
        }}
        onDragOver={(e) => {
          if (!e.dataTransfer.types.includes("Files")) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = editable && flow ? "copy" : "none";
          setDropHover(editable && !!flow);
        }}
        onDragLeave={(e) => {
          if (
            !(e.relatedTarget instanceof Node) ||
            !e.currentTarget.contains(e.relatedTarget)
          )
            setDropHover(false);
        }}
        onDrop={(e) => {
          if (!e.dataTransfer.types.includes("Files")) return;
          e.preventDefault();
          setDropHover(false);
          if (editable && flow)
            void dropFiles(
              Array.from(e.dataTransfer.files),
              flow.screenToFlowPosition({ x: e.clientX, y: e.clientY }),
            );
        }}
      >
        <ReactFlow<CanvasNode>
          deleteKeyCode={null}
          panOnScroll
          panOnScrollSpeed={1.2}
          zoomOnScroll={false}
          zoomOnPinch
          zoomOnDoubleClick={false}
          onNodeClick={(event, node) => {
            if (!canvasPick) {
              if (
                event.shiftKey ||
                event.metaKey ||
                event.ctrlKey ||
                (event.target as Element).closest(
                  "button,a,select,video,audio,.react-flow__handle",
                )
              )
                return;
              const kind = generationType(node);
              setChatCardId(kind ? node.id : undefined);
              if (kind)
                revealComposer(
                  (event.target as Element).closest(".react-flow__node"),
                );
              return;
            }
            const photo = (event.target as Element).closest<HTMLElement>(
              "[data-canvas-photo]",
            )?.dataset.canvasPhoto;
            const candidates = nodeRefs(node).filter(
              (r) =>
                !photo || (photo === "cover" && !!r.url) || r.key === photo,
            );
            setCanvasPick((prev) => {
              if (!prev || !candidates.length) return prev;
              const chosen = new Set(candidates.map((r) => r.key));
              return {
                ...prev,
                refs: candidates.every((r) =>
                  prev.refs.some((p) => p.key === r.key),
                )
                  ? prev.refs.filter((r) => !chosen.has(r.key))
                  : distinctRefs([...prev.refs, ...candidates]),
              };
            });
          }}
          onPaneClick={() => {
            if (!canvasPick && chatCardId !== canvasChatId)
              setChatCardId(undefined);
            pane.current?.focus({ preventScroll: true });
          }}
          onPaneContextMenu={(event) => {
            event.preventDefault();
            if (
              editable &&
              (event.target as Element).closest(".react-flow__pane") &&
              !(event.target as Element).closest(
                ".react-flow__node, .react-flow__edge, .react-flow__nodesselection",
              )
            )
              setMenu({ x: event.clientX, y: event.clientY, addOnly: false });
          }}
          panOnDrag={editable ? [1, 2] : true}
          selectionOnDrag={editable}
          selectionMode={SelectionMode.Partial}
          selectionKeyCode={editable ? "Shift" : null}
          nodesDraggable={editable && !hand && !canvasPick}
          nodesConnectable={editable && !hand}
          nodeDragThreshold={3}
          nodeClickDistance={3}
          connectionRadius={30}
          isValidConnection={(edge) =>
            edge.source !== edge.target &&
            !doc.nodes.some(
              (n) =>
                (n.id === edge.source || n.id === edge.target) &&
                isAnnotation(n),
            )
          }
          autoPanOnNodeDrag
          autoPanOnSelection
          autoPanOnConnect
          autoPanSpeed={15}
          onlyRenderVisibleElements={doc.nodes.length > 80}
          onNodeDragStart={() => {
            userMovedView.current = true;
            dragging.current = true;
          }}
          onSelectionDragStart={() => {
            dragging.current = true;
          }}
          proOptions={{ hideAttribution: true }}
          nodes={
            canvasPick
              ? doc.nodes.map((n) =>
                  nodeRefs(n).some((r) =>
                    canvasPick.refs.some((s) => s.key === r.key),
                  )
                    ? { ...n, className: styles.referenceSelected }
                    : n,
                )
              : doc.nodes
          }
          edges={edges}
          nodeTypes={nodeTypes}
          onInit={initializeFlow}
          fitView={!searchNode && !initialBoard?.viewport}
          fitViewOptions={{ padding: 0.16, maxZoom: 1 }}
          defaultViewport={initialBoard?.viewport}
          minZoom={0.15}
          maxZoom={2}
          onMoveStart={(event) => {
            if (event) userMovedView.current = true;
          }}
          onMoveEnd={(event, viewport) =>
            !cardPan.current &&
            setDoc(
              (d) =>
                d && {
                  ...d,
                  viewport,
                  ...(event ? { lastMovedPicture: null } : {}),
                },
            )
          }
          onNodeDragStop={(_, node) => {
            dragging.current = false;
            setGuides([]);
            if (
              !flow ||
              (node.data.kind !== "media" && node.data.kind !== "project")
            )
              return;
            const viewport = flow.getViewport();
            setDoc((d) => d && { ...d, viewport, lastMovedPicture: node.id });
          }}
          onNodesChange={(changes) => {
            let resolved = changes;
            if (
              dragging.current &&
              flow &&
              pane.current &&
              changes.some((c) => c.type === "position" && c.position)
            ) {
              const { x, y, zoom } = flow.getViewport();
              const alignment = alignDrag(changes, flow.getNodes(), zoom, {
                x: -x / zoom,
                y: -y / zoom,
                width: pane.current.clientWidth / zoom,
                height: pane.current.clientHeight / zoom,
              });
              resolved = alignment.changes;
              setGuides(alignment.guides);
            }
            const edited = changes.some(
              (c) =>
                c.type !== "select" &&
                (c.type !== "dimensions" || c.resizing !== undefined),
            );
            setDoc(
              (d) =>
                d && {
                  ...d,
                  editedAt: edited ? Date.now() : d.editedAt,
                  nodes: applyNodeChanges(resolved, d.nodes),
                },
              edited ? "graph-" + gestureId.current : undefined,
            );
          }}
          onEdgesChange={(changes) =>
            setDoc(
              (d) =>
                d && {
                  ...d,
                  editedAt: changes.some((c) => c.type !== "select")
                    ? Date.now()
                    : d.editedAt,
                  edges: applyEdgeChanges(changes, d.edges),
                },
              changes.some((c) => c.type !== "select")
                ? "graph-" + gestureId.current
                : undefined,
            )
          }
          onConnectEnd={(event, connection) => {
            if (
              !editable ||
              !flow ||
              canvasPick ||
              connection.isValid ||
              connection.toHandle ||
              connection.fromHandle?.type !== "source"
            )
              return;
            const pointer =
              "changedTouches" in event ? event.changedTouches[0] : event;
            if (!pointer || event.type === "touchcancel") return;
            const { clientX: x, clientY: y } = pointer;
            const background = document.elementFromPoint(x, y);
            if (
              !background?.matches(
                ".react-flow__pane, .react-flow__viewport",
              ) ||
              !pane.current?.contains(background)
            )
              return;
            const source = connection.fromHandle.nodeId;
            setMenu({
              x,
              y,
              addOnly: true,
              wire: {
                source,
                handle: connection.fromHandle.id ?? null,
                point: flow.screenToFlowPosition({ x, y }),
              },
            });
          }}
          onConnect={(connection) =>
            setDoc((d) => {
              if (!d) return d;
              const edges = addEdge(connection, d.edges);
              return edges === d.edges
                ? d
                : { ...d, edges, editedAt: Date.now() };
            }, true)
          }
          defaultEdgeOptions={{
            type: "default",
            style: { stroke: "#222226", strokeWidth: 1.6 },
          }}
        >
          <Background
            variant={BackgroundVariant.Dots}
            gap={20}
            size={1}
            color="#dddddd"
          />
          <ViewportPortal>
            {guides.length > 0 && (
              <svg aria-hidden="true" className={styles.guides}>
                {guides.map((g) => (
                  <line
                    key={g.axis}
                    x1={g.axis === "x" ? g.at : g.start}
                    x2={g.axis === "x" ? g.at : g.end}
                    y1={g.axis === "y" ? g.at : g.start}
                    y2={g.axis === "y" ? g.at : g.end}
                    vectorEffect="non-scaling-stroke"
                  />
                ))}
              </svg>
            )}
          </ViewportPortal>
          <Controls position="bottom-left" showInteractive={false}>
            {can("write") && (
              <ControlButton
                title={t(locked ? "Unlock canvas" : "Lock canvas")}
                aria-label={t(locked ? "Unlock canvas" : "Lock canvas")}
                aria-pressed={locked}
                onClick={() => setLocked((v) => !v)}
              >
                {locked ? <LockSimpleIcon /> : <LockSimpleOpenIcon />}
              </ControlButton>
            )}
          </Controls>
          <MiniMap
            position="bottom-right"
            pannable
            zoomable
            nodeColor="#aaa9a4"
            maskColor="rgba(240,240,237,.7)"
          />
          {chatIds.map((key) => {
            const node = doc.nodes.find((n) => n.id === key);
            const source = node ? cardContent(node) : undefined;
            const goal = node ? generationType(node) : "canvas";
            return (
              <CardChatBox
                key={key}
                visible={chatCardId === key && !canvasPick}
                boardId={doc.id}
                anchor={node?.id}
                target={goal}
                linked={
                  node && chatCardId === key
                    ? connectedMaterials(doc, key, nodeRefs)
                    : undefined
                }
                canvasContext={
                  key === canvasChatId
                    ? () => canvasAgentContext(doc)
                    : undefined
                }
                completed={completeChat}
                projectReply={
                  key === canvasChatId && typeof run.data?.output === "string"
                    ? run.data.output
                    : undefined
                }
                cardId={key}
                title={
                  node && goal
                    ? t("{{type}} Agent", {
                        type: t(
                          nodeChoices.find((c) => c.id === goal)?.label ??
                            "Text",
                        ),
                      })
                    : t(
                        key === canvasChatId
                          ? "Canvas Agent"
                          : "Card conversation",
                      )
                }
                close={closeChat}
                local={refs}
                pickCanvas={(apply) =>
                  setCanvasPick({
                    apply,
                    refs: distinctRefs(
                      doc.nodes.filter((n) => n.selected).flatMap(nodeRefs),
                    ),
                  })
                }
                chat={
                  doc.cardChats?.[key] ??
                  (key === canvasChatId && thread
                    ? {
                        ...emptyCardChat,
                        threadId: thread.threadId,
                        sessionId: thread.sessionId,
                      }
                    : emptyCardChat)
                }
                canSend={!locked && can("run")}
                source={{
                  context:
                    key === canvasChatId
                      ? ""
                      : goal
                        ? [
                            "You work on this single " +
                              goal +
                              " generation node. Only produce or revise its " +
                              goal +
                              " content.",
                            goal === "text"
                              ? "Return the requested text."
                              : "Generate a " +
                                goal +
                                " workspace asset with available tools and report if unavailable.",
                            source?.text,
                          ]
                            .filter(Boolean)
                            .join("\n")
                        : (source?.text ?? ""),
                  assets: source?.asset ? [source.asset.id] : [],
                  cover: source?.cover ? source.project : undefined,
                }}
                update={updateChat}
              />
            );
          })}
        </ReactFlow>
        {canvasPick && (
          <div
            className={styles.pickBar}
            role="group"
            aria-label={t("Select from canvas")}
          >
            <span>{t("Select images on the canvas")}</span>
            <button type="button" onClick={() => setCanvasPick(null)}>
              {t("Cancel")}
            </button>
            <button
              type="button"
              disabled={!canvasPick.refs.length}
              onClick={() => {
                canvasPick.apply(canvasPick.refs);
                setCanvasPick(null);
              }}
            >
              {t("Insert references")} ({canvasPick.refs.length})
            </button>
          </div>
        )}
        {!canvasPick && chatCardId !== canvasChatId && (
          <button
            type="button"
            className={styles.canvasAgentLauncher}
            onClick={() => setChatCardId(canvasChatId)}
          >
            <SparkleIcon />
            {t("Canvas Agent")}
          </button>
        )}
        {thread && chat && (
          <Link className={styles.homeRun} to={chat}>
            {t(status)} ↗
          </Link>
        )}
        <nav className={styles.tools}>
          {back}
          <strong>{displayName}</strong>
          {assetDock && (
            <button
              type="button"
              data-open-assets
              aria-label={t("Asset library")}
              title={t("Asset library")}
              aria-haspopup="dialog"
              aria-expanded={assetDock.open}
              onClick={(e) => assetDock.toggle(e.currentTarget)}
            >
              <BooksIcon />
            </button>
          )}
          <button
            type="button"
            disabled={!editable}
            aria-label={t("Add node")}
            title={t("Add node")}
            aria-haspopup="menu"
            onClick={(event) => {
              const rect = event.currentTarget.getBoundingClientRect();
              setMenu({
                x: rect.left,
                y: rect.bottom + 4,
                addOnly: true,
                fromToolbar: true,
              });
            }}
          >
            <PlusIcon size={18} />
          </button>
        </nav>
        <input
          type="file"
          hidden
          ref={picker}
          onChange={(event) => {
            const dest = destination.current;
            if (dest && editable && event.target.files?.length)
              void dropFiles(Array.from(event.target.files), dest.point, dest);
          }}
        />
        {menu && editable && (
          <CanvasMenu
            at={menu}
            close={() => {
              setMenu(null);
            }}
            run={(action) =>
              command(action, menu.fromToolbar ? center() : menu, menu.wire)
            }
            cardActions={
              menuNode
                ? {
                    run: (action) =>
                      void actOnCard(action, menuNode, menu.photoId),
                    openConversation:
                      generationType(menuNode) || doc.cardChats?.[menuNode.id]
                        ? () => {
                            setCanvasPick(null);
                            setChatCardId(menuNode.id);
                            setMenu(null);
                          }
                        : undefined,
                    canSave: canExport,
                    canShare: canExport,
                    canEdit:
                      ["note", "text", "comment", "brief"].includes(
                        menuNode.data.kind,
                      ) ||
                      (menuNode.data.kind === "media" &&
                        (!menuContent?.asset ||
                          mediaKind(menuContent.asset) !== "image")) ||
                      (can("run") &&
                        (menuNode.data.kind === "agent" ||
                          (!!menuNode.data.job && !menuNode.data.job.engine) ||
                          !!menuContent?.cover ||
                          !!menuContent?.asset)),
                  }
                : undefined
            }
            canUndo={past.length > 0}
            canRedo={future.length > 0}
          />
        )}
        {briefEditor && (
          <Dialog
            open
            onOpenChange={(open) => {
              if (!open) setBriefEditor(null);
            }}
          >
            <DialogContent closeLabel={t("Close")}>
              <form
                className="grid gap-4 p-6"
                onSubmit={(e) => {
                  e.preventDefault();
                  const content = briefEditor.parts.filter(
                    (p) => p.type === "asset" || p.text,
                  );
                  const text = content
                    .map((p) =>
                      p.type === "text"
                        ? p.text
                        : "@" +
                          (briefEditor.images.find((a) => a.id === p.asset_id)
                            ?.name ?? p.asset_id),
                    )
                    .join("");
                  edit(briefEditor.id, text, content);
                  setBriefEditor(null);
                }}
              >
                <DialogTitle>{t("Creative brief")}</DialogTitle>
                <div className={styles.briefEdit}>
                  {briefEditor.parts.map((p, i) =>
                    p.type === "asset" ? (
                      <ImageChips
                        key={i}
                        images={briefEditor.images.filter(
                          (a) => a.id === p.asset_id,
                        )}
                      />
                    ) : (
                      <textarea
                        key={i}
                        rows={1}
                        aria-label={t("Creative brief")}
                        autoFocus={i === 0}
                        value={p.text}
                        onChange={(e) =>
                          setBriefEditor({
                            ...briefEditor,
                            parts: briefEditor.parts.map((part, index) =>
                              index === i
                                ? { type: "text", text: e.target.value }
                                : part,
                            ),
                          })
                        }
                      />
                    ),
                  )}
                </div>
                <Button type="submit">{t("Save")}</Button>
              </form>
            </DialogContent>
          </Dialog>
        )}
        {shareFile && (
          <Dialog
            open
            onOpenChange={(open) => {
              if (!open) setShareFile(null);
            }}
          >
            <DialogContent closeLabel={t("Close")}>
              <div className="grid gap-4 p-6">
                <DialogTitle>{t("Share card")}</DialogTitle>
                <p>{shareFile.name}</p>
                <div className="flex gap-2">
                  {navigator.canShare?.({ files: [shareFile] }) && (
                    <Button
                      onClick={() =>
                        void navigator
                          .share({ files: [shareFile] })
                          .then(() => setShareFile(null))
                          .catch((e: Error) => {
                            if (e.name !== "AbortError")
                              setDropError(e.message);
                          })
                      }
                    >
                      {t("System share")}
                    </Button>
                  )}
                  <Button
                    variant="outline"
                    onClick={() => {
                      downloadBlob(shareFile, shareFile.name);
                      setShareFile(null);
                    }}
                  >
                    {t("Download")}
                  </Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>
        )}
        {editor && can("run") && (
          <WorkflowDialog
            doc={doc}
            anchor={editor.anchor}
            photoId={editor.photoId}
            projectImages={doc.project ? images.get(doc.project) : undefined}
            preset={editor.preset}
            onAccept={accept}
            onClose={() => setEditor(null)}
          />
        )}
        <div className={styles.workflowNotices}>
          {doc.nodes
            .filter(
              (n) =>
                n.data.job?.state === "queued" &&
                (n.data.job.mode === "agent" || can("write")),
            )
            .map((n) => (
              <WorkflowRun
                key={n.id}
                id={n.id}
                project={doc.project}
                job={n.data.job!}
                finish={finish}
              />
            ))}
        </div>
        {latestOutput.some((id) => doc.nodes.some((n) => n.id === id)) && (
          <div className={styles.resultJump}>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                void flow?.fitView({
                  nodes: latestOutput.map((id) => ({ id })),
                  padding: 0.25,
                  maxZoom: 1,
                  duration: window.matchMedia(
                    "(prefers-reduced-motion: reduce)",
                  ).matches
                    ? 0
                    : 200,
                });
                setLatestOutput([]);
              }}
            >
              {t("View generated media")}
            </Button>
          </div>
        )}
        {dropHover && (
          <p className={styles.dropFeedback}>
            {t("Drop image, video or audio files here")}
          </p>
        )}
        {uploads > 0 && (
          <p className={styles.dropFeedback} role="status">
            {t("Uploading files")} · {uploads}
          </p>
        )}
        {dropError && (
          <p className={styles.warning} role="alert">
            {dropError}
          </p>
        )}
        {saveError && (
          <p className={styles.warning} role="alert">
            {t("Canvas changes could not be saved")}
          </p>
        )}
      </section>
    </Cards.Provider>
  );
}
