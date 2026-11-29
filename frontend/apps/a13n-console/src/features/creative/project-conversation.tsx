import { ArrowRightIcon } from "@phosphor-icons/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useSearchParams } from "react-router";
import { useAuth, useClient } from "../../auth/context";
import { useWorkspace } from "../../layout/workspace";
import { allPages, commandHeaders, data, type Schema } from "../../shared/api";
import { ErrorNotice } from "../../shared/feedback";
import { useIdempotency } from "../../shared/idempotency";
import { prepareConversationAgent } from "../agents/prepare";
import {
  CONSOLE_SESSION_LABELS,
  conversationQueries,
  invalidateConversation,
  runPath,
} from "../conversations/api";
import {
  canvasKey,
  createCanvas,
  galleryChanged,
  localCanvases,
} from "./canvas-model";
import { addOperation } from "./workflow-model";
import type { StudioProject } from "./studio-projects";
import styles from "./home.module.css";

import { ImageChips, useImageDraft, imageInputEvents } from "./image-chips";
import chipStyles from "./image-chips.module.css";
import type { Asset } from "./asset-media";

import { ReferenceField } from "./reference-field";
import {
  assetReferences,
  coverReference,
  composeMessage,
  type ReferencePart,
} from "./image-references";

const studioLabel = "a13n.studio";
const projectLabel = "a13n.project";

export function ProjectConversation({
  project,
  onBlank,
}: {
  project?: StudioProject;
  onBlank: () => void;
}) {
  const { t } = useTranslation();
  const { workspace, basePath, can } = useWorkspace();
  const client = useClient();
  const userId = useAuth().data?.user.value.id;
  const cache = useQueryClient();
  const navigate = useNavigate();
  const idempotency = useIdempotency();
  const input = useRef<HTMLTextAreaElement>(null);
  const submitting = useRef(false);
  const [params] = useSearchParams();
  const imageMode = params.get("mode") === "image" && can("write");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const draftKey =
    (project?.title ?? "blank") + (imageMode ? ":image" : ":agent");
  const attachments = useImageDraft(draftKey);
  const text = drafts[draftKey] ?? "";
  const recent = useQuery({
    ...conversationQueries(client, workspace.id).sessions(undefined, {
      label: [
        studioLabel + ":home",
        projectLabel + ":" + (project?.title ?? ""),
      ],
      sort: "updated_at",
      direction: "desc",
    }),
    enabled: !!project,
    refetchInterval: (q) =>
      q.state.data?.items.some((s) => s.preview?.status === "waiting")
        ? 4000
        : false,
  });
  const agents = useQuery({
    queryKey: ["agent-picker", workspace.id],
    enabled: can("run"),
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
  const available = (agents.data ?? []).filter(
    (a) => a.preset_kind !== "finding",
  );
  const selectedAgent =
    available.find((a) => a.preset_kind === "composer") ?? available[0];
  const session = project
    ? recent.data?.items.find(
        (s) =>
          s.preview &&
          s.origin?.application === "a13n-console" &&
          !s.labels["a13n.workflow"] &&
          s.labels[projectLabel] === project.title,
      )
    : undefined;
  const previous = session?.preview;
  async function submitToAgent(
    message: string,
    images: Asset[],
    content: ReferencePart[],
  ) {
    const prior = previous;
    const agent = selectedAgent;
    const api = client.workspace(workspace.id);
    let receipt;
    if (prior) {
      const body: Schema["Message"] = {
        kind: "message",
        delivery: "next_run",
        agent_id: prior.agent_id,
        payload: {
          content,
        },
      };
      receipt = data(
        await api.POST("/api/v1/threads/{thread_id}/inbox", {
          params: {
            path: { thread_id: prior.thread_id },
            header: commandHeaders(
              idempotency.forBody([prior.thread_id, body]),
            ),
          },
          body,
        }),
      );
    } else {
      if (!agent) throw new Error(t("Choose an agent"));
      await prepareConversationAgent(client, workspace.id, agent, can("write"));
      const parts = [...content];
      if (project) {
        const prefix = [
          project.displayName ?? t(project.title),
          t(project.brief),
        ]
          .filter(Boolean)
          .join("\n\n");
        const first = parts[0];
        if (first?.type === "text")
          parts[0] = { type: "text", text: prefix + "\n\n" + first.text };
        else parts.unshift({ type: "text", text: prefix });
      }
      const body: Schema["NewThread"] = {
        agent_id: agent.id,
        payload: {
          content: parts,
        },
        session: {
          title: project
            ? (project.displayName ?? t(project.title))
            : (message || images[0]?.name || "").slice(0, 72),
          origin: { application: "a13n-console", name: "Console" },
          labels: {
            ...CONSOLE_SESSION_LABELS,
            [studioLabel]: "home",
            ...(project ? { [projectLabel]: project.title } : {}),
          },
        },
      };
      receipt = data(
        await api.POST("/api/v1/threads", {
          params: { header: commandHeaders(idempotency.forBody(body)) },
          body,
        }),
      );
    }
    return receipt;
  }
  const send = useMutation({
    mutationFn: async () => {
      if (!userId) throw new Error(t("Sign in to create a canvas"));
      const message = text.trim();
      const delay = window.matchMedia?.("(prefers-reduced-motion: reduce)")
        ?.matches
        ? 0
        : 240;
      if (imageMode) {
        const boards = localCanvases(workspace.id, userId);
        const target =
          project &&
          boards
            .filter(
              (b) =>
                b.id === project.canvasId ||
                (b.project && b.project === project.title),
            )
            .sort(
              (a, b) =>
                (b.editedAt ?? 0) - (a.editedAt ?? 0) ||
                Number(b.id === project.canvasId) -
                  Number(a.id === project.canvasId),
            )[0];
        const baseName = t("Untitled project");
        let name = project?.title ?? baseName;
        if (!project) {
          const names = new Set(boards.map((b) => b.project));
          for (let i = 2; names.has(name); i++) name = baseName + " " + i;
        }
        const board = target ?? createCanvas(message, name);
        const ticket = crypto.randomUUID();
        const next = addOperation(
          board,
          ticket,
          {
            engine: "glm-image",
            mode: "agent",
            model: "glm-image",
            prompt: message,
            ratio: "1:1",
            seed: 0,
            sourceIds: [],
            state: "queued",
            ticket,
          },
          "brief",
        );
        next.editedAt = Date.now();
        localStorage.setItem(
          canvasKey(workspace.id, userId, board.id),
          JSON.stringify(next),
        );
        window.dispatchEvent(new Event(galleryChanged));
        await new Promise<void>((resolve) => window.setTimeout(resolve, delay));
        return { board: next, receipt: undefined, focus: ticket };
      }
      if (!previous && !selectedAgent && !localDraftOnly)
        throw new Error(t("Choose an agent"));
      const composed = await composeMessage(
        text,
        attachments.known,
        await attachments.save(),
        attachments.resolve,
      );
      const { images, content } = composed;
      const [receipt] = await Promise.all([
        localDraftOnly
          ? undefined
          : submitToAgent(composed.text, images, content),
        new Promise<void>((resolve) => window.setTimeout(resolve, delay)),
      ]);
      const thread = receipt && {
        sessionId: receipt.thread.session_id,
        threadId: receipt.thread.id,
        runId: receipt.run?.id,
        entryId: receipt.entry?.id,
      };
      const candidates = project
        ? localCanvases(workspace.id, userId)
            .filter(
              (b) => b.project === project.title || b.id === project.canvasId,
            )
            .sort((a, b) => (b.editedAt ?? 0) - (a.editedAt ?? 0))
        : [];
      const existing =
        (thread &&
          candidates.find((b) => b.thread?.threadId === thread.threadId)) ??
        candidates.find((b) => !b.thread);
      const board =
        existing ?? createCanvas(composed.text, project?.title, thread);
      let brief = board.nodes.find((n) => n.data.kind === "brief");
      if (existing) {
        const id = crypto.randomUUID();
        brief = {
          id,
          type: "card",
          position: {
            x: brief?.position.x ?? 276,
            y:
              Math.max(
                0,
                ...board.nodes.map(
                  (n) => n.position.y + (n.height ?? n.measured?.height ?? 240),
                ),
              ) + 64,
          },
          data: { kind: "brief", text: composed.text },
        };
        board.nodes.push(brief);
        if (board.nodes.some((n) => n.id === "agent"))
          board.edges.push({
            id: id + "-agent",
            source: id,
            sourceHandle: "out-8",
            target: "agent",
            targetHandle: "in-8",
          });
        board.thread = thread;
        board.editedAt = Date.now();
      }
      if (brief && images.length) {
        brief.data.images = images;
        brief.data.content = content;
      }
      localStorage.setItem(
        canvasKey(workspace.id, userId, board.id),
        JSON.stringify(board),
      );
      window.dispatchEvent(new Event(galleryChanged));
      return { board, receipt, focus: existing ? brief?.id : undefined };
    },
    onSuccess: ({ board, receipt, focus }) => {
      idempotency.reset();
      if (receipt)
        void invalidateConversation(cache, workspace.id, {
          sessionId: receipt.thread.session_id,
          threadId: receipt.thread.id,
          runId: receipt.run?.id,
        });
      void navigate(
        `${basePath}/home?canvas=${board.id}`,
        focus ? { state: { searchNode: focus } } : undefined,
      );
    },
    onSettled: () => {
      submitting.current = false;
    },
  });
  // A workspace with zero agents still supports an explicitly named local text draft.
  const localDraftOnly =
    !imageMode &&
    !previous &&
    agents.isSuccess &&
    !available.length &&
    !attachments.images.length &&
    !text.includes("\uFFF9");
  const canStartAgent =
    (!project || recent.isSuccess) &&
    previous?.status !== "waiting" &&
    Boolean(previous || selectedAgent || localDraftOnly);
  const canSend =
    can("run") &&
    (imageMode ? can("write") && text.trim().length <= 1000 : canStartAgent) &&
    (!!text.trim() || (!imageMode && attachments.images.length > 0)) &&
    !send.isPending;
  return (
    <section
      className={styles.conversation}
      aria-label={t("Project conversation")}
    >
      <form
        {...(!imageMode && can("run") && can("write") && !send.isPending
          ? imageInputEvents(attachments.add)
          : {})}
        className={styles.prompt}
        data-submitting={send.isPending || undefined}
        onSubmit={(event) => {
          event.preventDefault();
          if (!canSend || submitting.current) return;
          submitting.current = true;
          send.mutate();
        }}
      >
        <div className={chipStyles.line + " " + chipStyles.compact}>
          {!imageMode && (
            <ImageChips
              images={attachments.images}
              remove={attachments.remove}
              disabled={send.isPending}
            />
          )}
          <ReferenceField
            scope={draftKey}
            inputRef={input}
            plain={imageMode}
            addMenuHost={false}
            label={t("Message")}
            value={text}
            change={(value) =>
              setDrafts((prev) => ({ ...prev, [draftKey]: value }))
            }
            disabled={!can("run") || send.isPending}
            placeholder={
              imageMode
                ? t("Describe the image you want to generate…")
                : project
                  ? t(project.prompt)
                  : t("What would you like to create?")
            }
            local={[
              ...assetReferences(project?.media ?? []),
              ...(project?.cover
                ? [
                    coverReference(
                      project.title,
                      project.cover,
                      project.displayName ?? t(project.title),
                    ),
                  ]
                : []),
            ]}
            known={attachments.known}
            remember={attachments.remember}
            picked={attachments.images}
            attach={attachments.attach}
            upload={can("write")}
            add={attachments.add}
          />
        </div>
        <div className={styles.promptActions}>
          {previous && session ? (
            <Link
              to={runPath(
                basePath,
                {
                  session_id: session.id,
                  thread_id: previous.thread_id,
                  run_id: previous.run_id,
                },
                "chat",
              )}
            >
              {t(
                previous.status === "waiting"
                  ? "Review request"
                  : "Open conversation",
              )}{" "}
              ↗
            </Link>
          ) : (
            <button
              className={styles.blankLink}
              type="button"
              disabled={send.isPending}
              onClick={() => {
                onBlank();
                send.reset();
                input.current?.focus({ preventScroll: true });
              }}
            >
              {t("Start from a blank project")} <ArrowRightIcon size={14} />
            </button>
          )}
          <div className={styles.sendActions}>
            {!previous &&
              can("run") &&
              agents.isSuccess &&
              !available.length &&
              !imageMode && (
                <Link to={`${basePath}/agents`}>{t("Manage agents")}</Link>
              )}
            <button
              type="submit"
              className={styles.sendMessage}
              disabled={!canSend}
            >
              {t(localDraftOnly ? "Open draft canvas" : "Keep working")}{" "}
              <ArrowRightIcon size={17} />
            </button>
          </div>
        </div>
        <ErrorNotice error={send.error} />
      </form>
      <ErrorNotice error={recent.error} retry={() => void recent.refetch()} />
      <ErrorNotice error={agents.error} retry={() => void agents.refetch()} />
    </section>
  );
}
