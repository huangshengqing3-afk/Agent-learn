import { expect, it, vi } from "vitest";
import type { Client } from "../../service-client";
import {
  beginTurn,
  emptyCardChat,
  finishTurn,
  submitCardQuestion,
  type CardQuestion,
} from "./card-chat";
const question: CardQuestion = {
  text: "Describe this shot",
  context: "Current card content\nScene 3",
  assets: ["asset-1"],
  model: "model-a",
  agent: {
    id: "agent-1",
    source: "custom",
    default_revision_id: "revision-1",
    preset_kind: null,
  },
};
it("keeps each question single-flight and ignores late results for a different turn", () => {
  const first = beginTurn(emptyCardChat, "one", question);
  expect(beginTurn(first, "two", question)).toBe(first);
  expect(finishTurn(first, "other", { reply: "late" })).toBe(first);
  const finished = finishTurn(first, "one", { reply: "A close-up" });
  const next = beginTurn(finished, "two", {
    ...question,
    text: "Make it warmer",
  });
  expect(next.turns.map((t) => t.text)).toEqual([
    "Describe this shot",
    "Make it warmer",
  ]);
  expect(next.turns[0]?.reply).toBe("A close-up");
  expect(
    finishTurn(next, "two", { error: "Quota exceeded" }).turns[1]?.error,
  ).toBe("Quota exceeded");
});
it("uses the selected model and card assets and addresses follow-ups to the same thread", async () => {
  const post = vi.fn().mockResolvedValue({
    data: {
      thread: { id: "thread", session_id: "session" },
      entry: { id: "entry" },
    },
  });
  const client = { workspace: () => ({ POST: post }) } as unknown as Client;
  const chat = beginTurn(emptyCardChat, "one", question);
  const receipt = await submitCardQuestion(
    client,
    "ws",
    "board",
    "note",
    chat,
    false,
  );
  expect(post).toHaveBeenCalledWith(
    "/api/v1/threads",
    expect.objectContaining({
      params: { header: { "Idempotency-Key": "one" } },
      body: expect.objectContaining({
        session: expect.objectContaining({
          labels: expect.objectContaining({
            "a13n.console": "debug",
            "a13n.card": "note",
          }),
        }),
        options: { overrides: { model: "model-a" } },
        payload: {
          content: [
            {
              type: "text",
              text: "Current card content\nScene 3",
            },
            { type: "asset", asset_id: "asset-1" },
            { type: "text", text: question.text },
          ],
        },
      }),
    }),
  );
  const next = beginTurn(
    { ...finishTurn(chat, "one", { reply: "Hi" }), threadId: receipt.threadId },
    "two",
    { ...question, model: "model-b" },
  );
  await submitCardQuestion(client, "ws", "board", "note", next, false);
  expect(post).toHaveBeenLastCalledWith("/api/v1/threads/{thread_id}/inbox", {
    params: {
      path: { thread_id: "thread" },
      header: { "Idempotency-Key": "two" },
    },
    body: expect.objectContaining({
      delivery: "next_run",
      options: { overrides: { model: "model-b" } },
    }),
  });
});

it("sends inline assets in sentence order even when filenames match and both are attached", async () => {
  const { composeMessage, assetReferences, token } =
    await import("./image-references");
  const assets = ["first", "second"].map((id) => ({
    id,
    name: "reference.png",
    content_type: "image/png",
  })) as import("./asset-media").Asset[];
  const refs = assetReferences(assets);
  const msg = await composeMessage(
    "Keep " + token("second") + " lit like " + token("first"),
    refs,
    assets,
    async (ref) => ref.asset!,
  );
  const post = vi.fn().mockResolvedValue({
    data: { thread: { id: "t", session_id: "s" }, entry: { id: "e" } },
  });
  const chat = beginTurn({ ...emptyCardChat, threadId: "t" }, "ticket", {
    ...question,
    assets: [],
    context: "",
    ...msg,
  });
  await submitCardQuestion(
    { workspace: () => ({ POST: post }) } as unknown as Client,
    "w",
    "board",
    "agent",
    chat,
    false,
  );
  expect(post.mock.calls[0][1].body.payload.content).toEqual([
    { type: "text", text: "Keep " },
    { type: "asset", asset_id: "second" },
    { type: "text", text: " lit like " },
    { type: "asset", asset_id: "first" },
  ]);
  expect(chat.turns[0].content).toEqual(msg.content);
});
