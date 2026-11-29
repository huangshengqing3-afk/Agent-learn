import { useTranslation } from "react-i18next";
import { Button } from "a13n-ui";
import styles from "./canvas.module.css";
import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError } from "../../service-client";
import { useClient } from "../../auth/context";
import { useWorkspace } from "../../layout/workspace";
import { allPages, data, uploadAsset } from "../../shared/api";
import { localResult, loadResult } from "./comfy-workflow";
import { type Asset, mediaKind } from "./asset-media";
import type { WorkflowJob } from "./workflow-model";

import { readImageJob, readCanvasRun, blockingCanvasRun } from "./canvas-run";
import { CanvasReview } from "./canvas-review";

export type Outcome = {
  state: "done" | "failed";
  assets: Asset[];
  message?: string;
};
export function WorkflowRun({
  id,
  job,
  finish,
  project,
}: {
  id: string;
  project?: string;
  job: WorkflowJob;
  finish: (id: string, result: Outcome) => void;
}) {
  const { t } = useTranslation();
  const client = useClient(),
    { workspace } = useWorkspace(),
    cache = useQueryClient();
  type Waiting = {
    state: "waiting";
    sessionId: string;
    threadId: string;
    runId: string;
  };
  const poll = useQuery<Outcome | Waiting | null>({
    queryKey: ["canvas-generation", workspace.id, id, job.ticket],
    retry: 2,
    refetchInterval: (q) => {
      if (q.state.data && q.state.data.state !== "waiting") return false;
      if (q.state.error) return job.engine === "glm-image" ? 10000 : false;
      return 4000;
    },
    queryFn: async ({ signal }): Promise<Outcome | Waiting | null> => {
      if (job.engine === "glm-image") {
        try {
          const status = await readImageJob(
            client,
            workspace.id,
            job.ticket,
            job.prompt,
            signal,
          );
          if (status.state === "queued") return null;
          return {
            state: status.state,
            assets: status.asset ? [status.asset] : [],
            message: status.message ?? undefined,
          };
        } catch (error) {
          if (
            error instanceof ApiError &&
            [400, 403, 409, 422].includes(error.status)
          )
            return { state: "failed", assets: [], message: error.message };
          throw error;
        }
      }
      if (job.mode === "agent") {
        const api = client.workspace(workspace.id);
        let run = job.ticket;
        if (job.threadId && job.entryId) {
          const entry = data(
            await api.GET("/api/v1/threads/{thread_id}/inbox/{entry_id}", {
              params: {
                path: { thread_id: job.threadId, entry_id: job.entryId },
              },
              signal,
            }),
          );
          if (entry.status === "failed" || entry.status === "withdrawn")
            return { state: "failed", assets: [], message: entry.status };
          if (!entry.assigned_run_id) {
            const blocker = await blockingCanvasRun(
              client,
              workspace.id,
              job.threadId,
              signal,
            );
            return blocker
              ? {
                  state: "waiting",
                  sessionId: blocker.session_id,
                  threadId: blocker.thread_id,
                  runId: blocker.id,
                }
              : null;
          }
          run = entry.assigned_run_id;
        }
        const result = await readCanvasRun(client, workspace.id, run, signal);
        if (result.status === "waiting")
          return {
            state: "waiting",
            sessionId: result.session_id,
            threadId: result.thread_id,
            runId: result.id,
          };
        if (result.status === "failed" || result.status === "cancelled")
          return {
            state: "failed",
            assets: [],
            message: result.failure?.message ?? result.status,
          };
        if (result.status !== "completed") return null;
        const assets = (
          await allPages((cursor) =>
            api
              .GET("/api/v1/assets", {
                params: { query: { limit: 100, cursor } },
                signal,
              })
              .then(data),
          )
        ).filter(
          (asset) =>
            !asset.retired_at &&
            asset.source?.run_id === result.id &&
            ["image", "video"].includes(mediaKind(asset)),
        );
        return {
          state: "done",
          assets,
          message:
            typeof result.output === "string"
              ? result.output
              : !assets.length
                ? "Agent returned no media"
                : undefined,
        };
      }
      const output = await localResult(job.ticket, signal);
      if (!output) return null;
      if (output.failure || !output.files?.length)
        return {
          state: "failed",
          assets: [],
          message: output.failure || "No generated media returned",
        };
      const assets: Asset[] = [];
      for (const [i, file] of output.files.entries()) {
        const media = await loadResult(file, signal);
        const asset = await uploadAsset(
          client,
          workspace.id,
          media,
          id + "-" + i,
        );
        cache.setQueryData(
          ["asset-media", workspace.id, asset.id, asset.version],
          media,
        );
        assets.push(asset);
      }
      return { state: "done", assets };
    },
  });
  useEffect(() => {
    if (poll.data && poll.data.state !== "waiting") {
      finish(id, poll.data);
      void cache.invalidateQueries({
        queryKey: ["workspace-assets", workspace.id],
      });
    }
  }, [poll.data, finish, id, workspace.id, cache]);
  if (!poll.isError && poll.data?.state === "waiting")
    return (
      <div className={styles.warning} role="status">
        {job.prompt.slice(0, 40)} · {t("Waiting for your response")} ·{" "}
        <CanvasReview
          {...poll.data}
          legacyLabels={{
            "a13n.studio": "home",
            ...(project ? { "a13n.project": project } : {}),
          }}
        />
      </div>
    );
  return poll.isError ? (
    <div className={styles.warning} role="alert">
      {t("Workflow status unavailable")} · {t(poll.error.message)}{" "}
      <Button size="xs" variant="outline" onClick={() => void poll.refetch()}>
        {t("Retry")}
      </Button>
    </div>
  ) : null;
}
