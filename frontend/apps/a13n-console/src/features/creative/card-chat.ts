import type { Client } from "../../service-client";
import {
  commandHeaders,
  data,
  uploadAsset,
  type Schema,
} from "../../shared/api";
import { prepareConversationAgent } from "../agents/prepare";
import { CONSOLE_SESSION_LABELS } from "../conversations/api";
import { projects } from "./studio-projects";

import type { Asset } from "./asset-media";

import type { ReferencePart } from "./image-references";
export const canvasChatId = "__canvas_agent__";

type Agent = Pick<
  Schema["Agent"],
  "id" | "source" | "preset_kind" | "default_revision_id"
>;
export type CardQuestion = {
  text: string;
  target?: import("./canvas-agent").GenerationType | "canvas";
  context: string;
  assets: string[];
  images?: Asset[];
  content?: ReferencePart[];
  cover?: string;
  model: string;
  agent?: Agent;
  engine?: "glm-image";
  imagePrompt?: string;
};
export type CardTurn = {
  images?: Asset[];
  content?: ReferencePart[];
  id: string;
  text: string;
  model: string;
  reply?: string;
  error?: string;
};
export type CardChat = {
  turns: CardTurn[];
  agentId?: string;
  threadId?: string;
  sessionId?: string;
  pending?: {
    id: string;
    question: CardQuestion;
    runId?: string;
    entryId?: string;
  };
};
export const emptyCardChat: CardChat = { turns: [] };
export type ChatChange = (chat: CardChat) => CardChat;
export function beginTurn(
  chat: CardChat,
  id: string,
  question: CardQuestion,
): CardChat {
  if (chat.pending) return chat;
  return {
    ...chat,
    pending: { id, question },
    turns: [
      ...chat.turns,
      {
        id,
        text: question.text,
        model: question.model,
        ...(question.content ? { content: question.content } : {}),
        ...(question.images?.length ? { images: question.images } : {}),
      },
    ],
  };
}
export function finishTurn(
  chat: CardChat,
  id: string,
  result: Pick<CardTurn, "reply" | "error">,
): CardChat {
  if (chat.pending?.id !== id) return chat;
  return {
    ...chat,
    pending: undefined,
    turns: chat.turns.map((turn) =>
      turn.id === id ? { ...turn, ...result } : turn,
    ),
  };
}
export async function submitCardQuestion(
  client: Client,
  workspaceId: string,
  boardId: string,
  cardId: string,
  chat: CardChat,
  canWrite: boolean,
) {
  const { id, question } = chat.pending!;
  if (!question.agent) throw new Error("Choose an agent");
  const api = client.workspace(workspaceId);
  const ids = [
    ...new Set([
      ...question.assets,
      ...(question.images ?? []).map((a) => a.id),
    ]),
  ];
  if (question.cover) {
    const cover = projects.find((p) => p.title === question.cover);
    if (!cover) throw new Error("Could not load preview");
    const response = await fetch(cover.cover);
    if (!response.ok) throw new Error("Could not load preview");
    const blob = await response.blob();
    const name = cover.title + ".webp";
    const asset = await uploadAsset(
      client,
      workspaceId,
      new File([blob], name, { type: blob.type }),
      "studio-cover-" + name,
    );
    ids.push(asset.id);
  }
  const payload: Schema["MessagePayload"] = {
    content: [
      ...(question.context
        ? [
            {
              type: "text" as const,
              text: question.context,
            },
          ]
        : []),
      ...ids
        .filter(
          (id) =>
            !question.content?.some(
              (p) => p.type === "asset" && p.asset_id === id,
            ),
        )
        .map((asset_id) => ({ type: "asset" as const, asset_id })),
      ...(question.content ??
        (question.text
          ? [{ type: "text" as const, text: question.text }]
          : [])),
    ],
  };
  const message = {
    agent_id: question.agent.id,
    options: { overrides: { model: question.model } },
    payload,
  };
  const header = commandHeaders(id);
  if (!chat.threadId || (chat.agentId && chat.agentId !== question.agent.id))
    await prepareConversationAgent(
      client,
      workspaceId,
      question.agent,
      canWrite,
    );
  const receipt = chat.threadId
    ? data(
        await api.POST("/api/v1/threads/{thread_id}/inbox", {
          params: { path: { thread_id: chat.threadId }, header },
          body: { ...message, kind: "message", delivery: "next_run" },
        }),
      )
    : data(
        await api.POST("/api/v1/threads", {
          params: { header },
          body: {
            ...message,
            session: {
              title: (question.text || question.images?.[0]?.name || "").slice(
                0,
                72,
              ),
              origin: { application: "a13n-console", name: "Console" },
              labels: {
                ...CONSOLE_SESSION_LABELS,
                "a13n.canvas": boardId,
                "a13n.card": cardId,
              },
            },
          },
        }),
      );
  if (!receipt.entry?.id && !receipt.run?.id)
    throw new Error("Missing run receipt");
  return {
    threadId: receipt.thread.id,
    sessionId: receipt.thread.session_id,
    entryId: receipt.entry?.id,
    runId: receipt.run?.id,
  };
}
