import { expect, it, vi } from "vitest";
import type { Client } from "../../service-client";
import { blockingCanvasRun, readCanvasRun } from "./canvas-run";

function mockRuns(state: { last_run_id: string; current_run_id?: string }) {
  const runs = [
    { id: "first", status: "waiting", trigger: "message" },
    {
      id: "second",
      status: "waiting",
      trigger: "resume",
      parent_run_id: "first",
    },
    {
      id: "third",
      status: "completed",
      trigger: "resume",
      parent_run_id: "second",
    },
    {
      id: "later",
      status: "failed",
      trigger: "message",
      parent_run_id: "third",
    },
  ];
  const get = vi.fn(async (path: string, { params }) => {
    if (path.endsWith("/{run_id}"))
      return {
        data: {
          ...runs.find((run) => run.id === params.path.run_id),
          thread_id: "t",
        },
      };
    if (path.endsWith("/{thread_id}")) return { data: { id: "t", ...state } };
    const tail = params.query.cursor === "next";
    return {
      data: {
        items: tail ? runs.slice(2) : runs.slice(0, 2),
        next_cursor: tail ? null : "next",
      },
    };
  });
  return {
    get,
    client: { workspace: () => ({ GET: get }) } as unknown as Client,
  };
}

it("follows each approval across pages and ignores a later independent turn", async () => {
  const { client } = mockRuns({ last_run_id: "later" });
  expect(await readCanvasRun(client, "ws", "first")).toMatchObject({
    id: "third",
    status: "completed",
  });
});

it("keeps the sealed run available for review until there is a successor", async () => {
  const { client, get } = mockRuns({ last_run_id: "first" });
  expect(await readCanvasRun(client, "ws", "first")).toMatchObject({
    id: "first",
    status: "waiting",
  });
  expect(get).toHaveBeenCalledTimes(2);
  expect(await blockingCanvasRun(client, "ws", "t")).toMatchObject({
    id: "first",
  });
});

it("does not prompt for an earlier approval while the successor runs", async () => {
  const { client, get } = mockRuns({
    last_run_id: "second",
    current_run_id: "third",
  });
  expect(await blockingCanvasRun(client, "ws", "t")).toBeUndefined();
  expect(get).toHaveBeenCalledTimes(1);
});
