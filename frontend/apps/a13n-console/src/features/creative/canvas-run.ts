import { ApiError, type Client } from "../../service-client";
import { allPages, data } from "../../shared/api";

// A waiting run is sealed. Approval starts a successor in the same thread.
export async function readCanvasRun(
  client: Client,
  workspace: string,
  runId: string,
  signal?: AbortSignal,
) {
  const api = client.workspace(workspace);
  const run = data(
    await api.GET("/api/v1/runs/{run_id}", {
      params: { path: { run_id: runId } },
      signal,
    }),
  );
  if (run.status !== "waiting") return run;
  const thread = data(
    await api.GET("/api/v1/threads/{thread_id}", {
      params: { path: { thread_id: run.thread_id } },
      signal,
    }),
  );
  if (
    thread.last_run_id === run.id &&
    (!thread.current_run_id || thread.current_run_id === run.id)
  )
    return run;
  const runs = await allPages((cursor) =>
    api
      .GET("/api/v1/threads/{thread_id}/runs", {
        params: {
          path: { thread_id: thread.id },
          query: { limit: 100, cursor },
        },
        signal,
      })
      .then(data),
  );
  const resumed = new Map(
    runs.filter((r) => r.trigger === "resume").map((r) => [r.parent_run_id, r]),
  );
  let next = resumed.get(run.id);
  while (next?.status === "waiting" && resumed.has(next.id))
    next = resumed.get(next.id);
  return next
    ? data(
        await api.GET("/api/v1/runs/{run_id}", {
          params: { path: { run_id: next.id } },
          signal,
        }),
      )
    : run;
}

// A queued follow-up cannot start until a previous waiting run is resolved.
export async function blockingCanvasRun(
  client: Client,
  workspace: string,
  threadId: string,
  signal?: AbortSignal,
) {
  const api = client.workspace(workspace);
  const thread = data(
    await api.GET("/api/v1/threads/{thread_id}", {
      params: { path: { thread_id: threadId } },
      signal,
    }),
  );
  if (thread.current_run_id || !thread.last_run_id) return undefined;
  const run = data(
    await api.GET("/api/v1/runs/{run_id}", {
      params: { path: { run_id: thread.last_run_id } },
      signal,
    }),
  );
  return run.status === "waiting" ? run : undefined;
}

export async function readImageJob(
  client: Client,
  workspace: string,
  ticket: string,
  prompt: string,
  signal?: AbortSignal,
) {
  const api = client.workspace(workspace);
  const path = "/api/v1/image-jobs/{job_id}";
  const params = { path: { job_id: ticket } };
  try {
    return data(await api.GET(path, { params, signal }));
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 404) throw error;
    return data(await api.PUT(path, { params, body: { prompt }, signal }));
  }
}
