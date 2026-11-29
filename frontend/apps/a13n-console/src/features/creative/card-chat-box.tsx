import { Tooltip, TooltipTrigger, TooltipPopup } from "a13n-ui";
import {
  imageReferencePrompt,
  type ConnectedInputs,
} from "./canvas-connected-inputs";
import { NodeToolbar, Position } from "@xyflow/react";
import { canvasReply, type CanvasAction } from "./canvas-agent";
import { mediaKind, type Asset } from "./asset-media";
import { useEffect, useRef, useState } from "react";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowUpIcon,
  SparkleIcon,
  CaretDownIcon,
  ArrowsOutSimpleIcon,
  ArrowsInSimpleIcon,
} from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { useClient } from "../../auth/context";
import { useWorkspace } from "../../layout/workspace";
import { allPages, data } from "../../shared/api";
import { ApiError } from "../../service-client";
import { workspaceModelsQuery } from "../models/api";
import { readImageJob, readCanvasRun, blockingCanvasRun } from "./canvas-run";
import { CanvasReview } from "./canvas-review";
import {
  beginTurn,
  finishTurn,
  submitCardQuestion,
  type CardChat,
  type CardQuestion,
  type ChatChange,
} from "./card-chat";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
} from "./shadcn/input-group";
import styles from "./canvas.module.css";

import { ImageChips, useImageDraft, imageInputEvents } from "./image-chips";
import chipStyles from "./image-chips.module.css";
import { ReferenceField, MessageParts } from "./reference-field";
import { composeMessage, type ImageReference } from "./image-references";
type Props = {
  visible: boolean;
  projectReply?: string;
  linked?: ConnectedInputs;
  canvasContext?: () => string;
  anchor?: string;
  target?: CardQuestion["target"];
  completed?: (
    id: string,
    turn: string,
    reply: string,
    asset?: Asset,
    actions?: CanvasAction[],
  ) => void;
  title: string;
  close: () => void;
  local: ImageReference[];
  pickCanvas: (apply: (refs: ImageReference[]) => void) => void;
  boardId: string;
  cardId: string;
  chat: CardChat;
  canSend: boolean;
  source: Pick<CardQuestion, "context" | "assets" | "cover">;
  update: (cardId: string, change: ChatChange) => void;
};
export function CardChatBox({
  visible,
  projectReply,
  linked,
  canvasContext,
  anchor,
  target,
  completed,
  title,
  close,
  local,
  pickCanvas,
  boardId,
  cardId,
  chat,
  canSend,
  source,
  update,
}: Props) {
  const { t } = useTranslation();
  const client = useClient(),
    { workspace, can, basePath } = useWorkspace();
  const [draft, setDraft] = useState(""),
    [model, setModel] = useState(""),
    [collapsed, setCollapsed] = useState(false);
  const history = useRef<HTMLDivElement>(null);
  const editor = useRef<HTMLElement>(null);
  const [writing, setWriting] = useState(false);
  const models = useQuery({
    ...workspaceModelsQuery(client, workspace.id),
    enabled: canSend && visible,
    staleTime: 60000,
  });
  const agents = useQuery({
    queryKey: ["agent-picker", workspace.id],
    enabled: canSend && visible,
    staleTime: 60000,
    queryFn: ({ signal }) =>
      allPages((cursor) =>
        client
          .workspace(workspace.id)
          .GET("/api/v1/agents", {
            params: { query: { cursor, limit: 100, archived: false } },
            signal,
          })
          .then(data),
      ),
  });
  const cache = useQueryClient();
  const choices = models.data?.filter((m) => m.enabled) ?? [];
  const preferred = model || chat.turns.at(-1)?.model;
  const imagePrompt = imageReferencePrompt(draft.trim(), linked?.texts ?? []);
  const acceptsDirectImage =
    target === "image" && can("write") && !linked?.media.length;
  const hasLinked = Boolean(linked?.texts.length || linked?.media.length);
  const directImage =
    acceptsDirectImage && (!preferred || preferred === "glm-image");
  const chosen = choices.find((m) => m.key === preferred) ?? choices[0];
  const [agentId, setAgentId] = useState("");
  const [addMenuHost, setAddMenuHost] = useState<HTMLSpanElement | null>(null);
  const availableAgents =
    agents.data?.filter((a) => a.preset_kind !== "finding") ?? [];
  const agent =
    availableAgents.find((a) => a.id === (agentId || chat.agentId)) ??
    (anchor
      ? availableAgents.find((a) => a.preset_kind === "composer")
      : undefined) ??
    (anchor || availableAgents.length === 1 ? availableAgents[0] : undefined);
  const pending = chat.pending,
    accepted = !!(
      pending?.runId ||
      pending?.entryId ||
      pending?.question.engine === "glm-image"
    );
  const request = useQuery({
    queryKey: ["card-chat-submit", workspace.id, boardId, cardId, pending?.id],
    enabled: canSend && !!pending && !accepted,
    queryFn: () =>
      submitCardQuestion(
        client,
        workspace.id,
        boardId,
        cardId,
        chat,
        can("write"),
      ),
    retry: false,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });
  useEffect(() => {
    if (!pending || accepted) return;
    if (request.data) {
      const receipt = request.data;
      update(cardId, (c) =>
        c.pending?.id === pending.id
          ? {
              ...c,
              agentId: c.pending.question.agent?.id,
              threadId: receipt.threadId,
              sessionId: receipt.sessionId,
              pending: {
                ...c.pending,
                entryId: receipt.entryId,
                runId: receipt.runId,
              },
            }
          : c,
      );
    } else if (
      request.error instanceof ApiError &&
      request.error.status >= 400 &&
      request.error.status < 500 &&
      request.error.status !== 429
    ) {
      const error = request.error.message;
      update(cardId, (c) => finishTurn(c, pending.id, { error }));
    }
  }, [pending, accepted, request.data, request.error, update, cardId]);
  const status = useQuery<{
    reply?: string;
    error?: string;
    waiting?: string;
    asset?: Asset;
    actions?: CanvasAction[];
  }>({
    queryKey: [
      "card-chat-run",
      workspace.id,
      boardId,
      cardId,
      pending?.id,
      pending?.runId,
      pending?.entryId,
    ],
    enabled: !!pending && accepted,
    queryFn: async ({ signal }) => {
      const api = client.workspace(workspace.id);
      if (pending!.question.engine === "glm-image") {
        try {
          const job = await readImageJob(
            client,
            workspace.id,
            pending!.id,
            pending!.question.imagePrompt ?? pending!.question.text,
            signal,
          );
          if (job.state === "queued") return {};
          if (job.state === "failed" || !job.asset)
            return { error: job.message || t("Agent returned no media") };
          return { asset: job.asset, reply: job.asset.name };
        } catch (error) {
          if (
            error instanceof ApiError &&
            [400, 403, 409, 422].includes(error.status)
          )
            return { error: error.message };
          throw error;
        }
      }
      let runId = pending!.runId;
      if (!runId) {
        const entry = data(
          await api.GET("/api/v1/threads/{thread_id}/inbox/{entry_id}", {
            params: {
              path: { thread_id: chat.threadId!, entry_id: pending!.entryId! },
            },
            signal,
          }),
        );
        if (entry.status === "failed" || entry.status === "withdrawn")
          return { error: entry.status };
        runId = entry.assigned_run_id ?? undefined;
      }
      if (!runId)
        return {
          waiting: (
            await blockingCanvasRun(
              client,
              workspace.id,
              chat.threadId!,
              signal,
            )
          )?.id,
        };
      const run = await readCanvasRun(client, workspace.id, runId, signal);
      if (run.status === "completed") {
        const goal = pending!.question.target;
        if (goal === "canvas") {
          const result = canvasReply(run.output);
          return { ...result, reply: result.reply || t("Completed") };
        }
        const reply =
          typeof run.output === "string"
            ? run.output
            : run.output == null
              ? ""
              : JSON.stringify(run.output, null, 2);
        if (goal && goal !== "text") {
          const assets = await allPages((cursor) =>
            api
              .GET("/api/v1/assets", {
                params: { query: { cursor, limit: 100 } },
                signal,
              })
              .then(data),
          );
          const asset = assets.find(
            (a) =>
              a.source?.run_id === run.id &&
              !a.retired_at &&
              mediaKind(a) === goal,
          );
          if (!asset)
            return {
              error: [reply, t("Agent returned no media")]
                .filter(Boolean)
                .join("\n"),
            };
          return { reply: reply || asset.name, asset };
        }
        return { reply: reply || t("No text returned") };
      }
      if (run.status === "failed" || run.status === "cancelled")
        return { error: run.failure?.message || t(run.status) };
      return { waiting: run.status === "waiting" ? run.id : undefined };
    },
    retry: false,
    refetchInterval: (q) =>
      q.state.data?.reply || q.state.data?.error
        ? false
        : q.state.error
          ? 6000
          : 1500,
  });
  useEffect(() => {
    const result = status.data;
    if (pending && result?.reply && completed && pending.question.target) {
      completed(cardId, pending.id, result.reply, result.asset, result.actions);
      if (result.asset)
        void cache.invalidateQueries({
          queryKey: ["workspace-assets", workspace.id],
        });
      return;
    }
    if (pending && (result?.reply || result?.error))
      update(cardId, (c) =>
        finishTurn(c, pending.id, { reply: result.reply, error: result.error }),
      );
  }, [status.data, pending, update, cardId, completed, cache, workspace.id]);
  useEffect(() => {
    if (visible && history.current)
      history.current.scrollTop = history.current.scrollHeight;
  }, [chat.turns, collapsed, visible]);
  const attachments = useImageDraft(cardId);
  const [uploading, setUploading] = useState(false);
  const sending = useRef(false);
  const [uploadError, setUploadError] = useState("");
  async function send() {
    const text = draft.trim();
    if (
      (!text && !attachments.images.length && !hasLinked) ||
      (!directImage && (!chosen || !agent)) ||
      pending ||
      !canSend ||
      sending.current
    )
      return;
    if (
      directImage &&
      (attachments.images.length ||
        draft.includes("\uFFF9") ||
        Array.from(text).length > 1000 ||
        imagePrompt.missing)
    ) {
      setUploadError(
        t("GLM-Image accepts a text prompt of up to 1000 characters."),
      );
      return;
    }
    sending.current = true;
    setUploading(true);
    setUploadError("");
    try {
      const composed = await composeMessage(
        draft,
        attachments.known,
        [
          ...(await attachments.save()),
          ...(await Promise.all(
            (linked?.media ?? []).map(
              (ref) => ref.asset ?? attachments.resolve(ref),
            ),
          )),
        ],
        attachments.resolve,
      );
      const id = crypto.randomUUID();
      const question = {
        ...source,
        target,
        images: composed.images,
        content: [
          ...(linked?.texts ?? []).map((ref) => ({
            type: "text" as const,
            text: ref.text + "\n\n",
          })),
          ...composed.content,
        ],
        imagePrompt: directImage && hasLinked ? imagePrompt.prompt : undefined,
        context: canvasContext
          ? canvasContext()
          : source.context
            ? (target === "canvas" ? "" : t("Current card content") + "\n") +
              source.context
            : "",
        model: directImage ? "glm-image" : chosen!.key,
        engine: directImage ? ("glm-image" as const) : undefined,
        agent: agent && {
          id: agent.id,
          source: agent.source,
          preset_kind: agent.preset_kind,
          default_revision_id: agent.default_revision_id,
        },
        text: composed.text,
      };
      update(cardId, (c) => beginTurn(c, id, question));
      setDraft("");
      attachments.clear();
      setCollapsed(false);
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : String(error));
    } finally {
      sending.current = false;
      setUploading(false);
    }
  }
  const issue =
    request.isError && pending && !accepted
      ? request
      : status.isError && accepted
        ? status
        : undefined;
  if (!visible) return null;
  const composer = (
    <section
      ref={editor}
      data-writing={writing || undefined}
      data-anchored={anchor ? true : undefined}
      onKeyDown={(event) => {
        if (event.key === "Escape" && !event.nativeEvent.isComposing) {
          event.preventDefault();
          event.stopPropagation();
          close();
        }
      }}
      className={`${styles.cardChat} ${chipStyles.compact} nodrag nopan nokey`}
      aria-label={title}
      onDrop={(e) => {
        if (e.dataTransfer.types.includes("Files")) {
          e.stopPropagation();
          e.preventDefault();
        }
      }}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("Files")) {
          e.stopPropagation();
          e.preventDefault();
        }
      }}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      <header className={styles.dockHeading}>
        <strong>{title}</strong>
        <button type="button" onClick={close} aria-label={t("Close")}>
          ×
        </button>
      </header>
      {projectReply && (
        <p className={styles.projectReply} data-scroll-content>
          {projectReply}
        </p>
      )}
      {chat.turns.length > 0 && (
        <>
          <button
            type="button"
            className={styles.chatHeading}
            aria-expanded={!collapsed}
            onClick={() => setCollapsed(!collapsed)}
          >
            <span>
              <SparkleIcon size={14} />
              {t("Conversation history")}
            </span>
            <CaretDownIcon
              size={12}
              style={{ rotate: collapsed ? "-90deg" : undefined }}
            />
          </button>
          {!collapsed && (
            <div
              className={styles.chatLog}
              data-scroll-content
              ref={history}
              role="log"
            >
              {chat.turns.map((turn) => (
                <div key={turn.id}>
                  <p className={styles.chatQuestion}>
                    <b>{t("You")}</b>
                    {turn.content ? (
                      <MessageParts
                        content={turn.content}
                        images={turn.images ?? []}
                      />
                    ) : (
                      <>
                        <ImageChips images={turn.images ?? []} />
                        {turn.text}
                      </>
                    )}
                  </p>
                  {turn.reply && (
                    <p>
                      <b>{t("Agent")}</b>
                      {turn.reply}
                    </p>
                  )}
                  {turn.error && (
                    <p role="alert">
                      <b>{t("Failed")}</b>
                      {t(turn.error)}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </>
      )}
      {pending && !issue && (
        <small role="status">
          {status.data?.waiting && chat.sessionId && chat.threadId ? (
            <CanvasReview
              sessionId={chat.sessionId}
              threadId={chat.threadId}
              runId={status.data.waiting}
              legacyLabels={{ "a13n.canvas": boardId, "a13n.card": cardId }}
            />
          ) : (
            t("Waiting for Agent…")
          )}
        </small>
      )}
      {issue && (
        <small role="alert">
          {issue.error?.message}{" "}
          <button type="button" onClick={() => void issue.refetch()}>
            {t("Retry")}
          </button>
          {pending && (
            <button
              type="button"
              disabled={issue.isFetching}
              onClick={() =>
                update(cardId, (c) =>
                  finishTurn(c, pending.id, {
                    error:
                      issue.error?.message || t("Stopped tracking this turn"),
                  }),
                )
              }
            >
              {t("Stop tracking this turn")}
            </button>
          )}
        </small>
      )}
      {uploadError && <small role="alert">{uploadError}</small>}
      <form
        {...(canSend && can("write") && !uploading
          ? imageInputEvents(attachments.add)
          : {})}
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <InputGroup className={styles.chatEntry}>
          {hasLinked && (
            <div
              className={styles.connectedMaterials}
              role="group"
              aria-label={t("Connected materials")}
            >
              {linked?.texts.map((ref) => (
                <Tooltip key={ref.id}>
                  <TooltipTrigger
                    render={
                      <button type="button" className={styles.connectedText} />
                    }
                  >
                    <span aria-hidden="true">¶</span>
                    <span>
                      {ref.text
                        .split("\n")
                        .find(Boolean)
                        ?.replace(/^#+\s*/, "")}
                    </span>
                  </TooltipTrigger>
                  <TooltipPopup
                    className={styles.connectedPreview}
                    sideOffset={6}
                  >
                    {ref.text}
                  </TooltipPopup>
                </Tooltip>
              ))}
              <ImageChips images={linked?.media ?? []} />
            </div>
          )}
          {directImage && imagePrompt.shortened && (
            <details className={styles.promptPreview}>
              <summary>{t("Preview shortened image prompt")}</summary>
              <p>{imagePrompt.prompt}</p>
            </details>
          )}
          <div className={chipStyles.line}>
            <ImageChips
              images={attachments.images}
              remove={attachments.remove}
              disabled={uploading}
            />
            <ReferenceField
              scope={cardId}
              label={t("Message")}
              placeholder={t("Ask Agent or @ an image…")}
              value={draft}
              change={setDraft}
              local={local}
              known={attachments.known}
              remember={attachments.remember}
              picked={attachments.images}
              attach={attachments.attach}
              upload={can("write")}
              disabled={!canSend || uploading}
              add={attachments.add}
              addMenuHost={anchor ? addMenuHost : undefined}
              pickCanvas={pickCanvas}
            />
          </div>
          {canSend && (
            <InputGroupAddon align="block-end" className={styles.chatSettings}>
              {anchor ? (
                <span ref={setAddMenuHost} className={styles.chatAdd} />
              ) : (
                <select
                  aria-label={t("Agent")}
                  disabled={directImage || !!pending || !availableAgents.length}
                  value={agent?.id ?? ""}
                  onChange={(e) => setAgentId(e.target.value)}
                >
                  <option value="">{t("Choose an agent")}</option>
                  {availableAgents.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              )}
              <select
                aria-label={t("Model")}
                value={directImage ? "glm-image" : (chosen?.key ?? "")}
                disabled={(!choices.length && !directImage) || !!pending}
                onChange={(e) => setModel(e.target.value)}
              >
                {acceptsDirectImage && (
                  <option value="glm-image">{t("GLM-Image")}</option>
                )}
                {!choices.length && !directImage && (
                  <option value="">
                    {t(models.isPending ? "Loading…" : "No enabled models")}
                  </option>
                )}
                {choices.map((m) => (
                  <option key={m.key} value={m.key}>
                    {m.name}
                  </option>
                ))}
              </select>
              {!directImage &&
                ((!availableAgents.length && agents.isSuccess) ||
                  (!choices.length && models.isSuccess)) && (
                  <Link
                    to={
                      basePath +
                      (!availableAgents.length ? "/agents" : "/models")
                    }
                  >
                    {t(!availableAgents.length ? "Manage agents" : "Models")}
                  </Link>
                )}
              {(agents.isError || models.isError) && (
                <button
                  type="button"
                  onClick={() => {
                    void agents.refetch();
                    void models.refetch();
                  }}
                >
                  {t("Retry")}
                </button>
              )}
              <button
                type="button"
                className={styles.chatExpand}
                aria-label={t(
                  writing ? "Collapse card editor" : "Expand card editor",
                )}
                title={t(
                  writing ? "Collapse card editor" : "Expand card editor",
                )}
                aria-expanded={writing}
                onClick={() => {
                  setWriting(!writing);
                  editor.current
                    ?.querySelector<HTMLTextAreaElement>("textarea")
                    ?.focus({ preventScroll: true });
                }}
              >
                {writing ? (
                  <ArrowsInSimpleIcon size={15} />
                ) : (
                  <ArrowsOutSimpleIcon size={15} />
                )}
              </button>
            </InputGroupAddon>
          )}
          <InputGroupButton
            className={styles.chatSend}
            size="sm"
            type="submit"
            aria-label={t("Send")}
            disabled={
              (!draft.trim() && !attachments.images.length && !hasLinked) ||
              uploading ||
              !canSend ||
              (!directImage && (!chosen || !agent)) ||
              !!pending
            }
          >
            {t("Send")}
            <ArrowUpIcon weight="bold" size={14} />
          </InputGroupButton>
        </InputGroup>
      </form>
    </section>
  );
  return anchor ? (
    <NodeToolbar
      nodeId={anchor}
      position={Position.Bottom}
      offset={10}
      isVisible
      className={styles.nodeComposer}
    >
      {composer}
    </NodeToolbar>
  ) : (
    composer
  );
}
