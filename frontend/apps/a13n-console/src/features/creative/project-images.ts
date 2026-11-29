import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth, useClient } from "../../auth/context";
import { useWorkspace } from "../../layout/workspace";
import { allPages, data } from "../../shared/api";
import { type Asset } from "./asset-media";

export function folderLinkKey(workspace: string, user: string, asset: string) {
  return JSON.stringify(["a13n.folder-image.v1", workspace, user, asset]);
}

export function useProjectImages() {
  const user = useAuth().data?.user.value.id;
  const client = useClient();
  const { workspace } = useWorkspace();
  const api = client.workspace(workspace.id);
  const assets = useQuery({
    queryKey: ["workspace-assets", workspace.id, "dock"],
    queryFn: ({ signal }) =>
      allPages((cursor) =>
        api
          .GET("/api/v1/assets", {
            params: { query: { cursor, limit: 50 } },
            signal,
          })
          .then(data),
      ),
  });
  const images = useMemo(
    () =>
      (assets.data ?? []).filter(
        (asset) =>
          !asset.retired_at && asset.content_type?.startsWith("image/"),
      ),
    [assets.data],
  );
  const runIds = [
    ...new Set(
      images.flatMap((asset) =>
        typeof asset.source?.run_id === "string" ? [asset.source.run_id] : [],
      ),
    ),
  ].sort();
  const ownership = useQuery({
    queryKey: ["studio-project-image-runs", workspace.id, runIds],
    enabled: runIds.length > 0,
    queryFn: async ({ signal }) => {
      const sessions = await allPages((cursor) =>
        api
          .GET("/api/v1/sessions", {
            params: {
              query: { label: ["a13n.studio:home"], cursor, limit: 100 },
            },
            signal,
          })
          .then(data),
      );
      const owners: Record<string, string> = {};
      const wanted = new Set(runIds);
      const projects = sessions.filter(
        (session) => session.labels?.["a13n.project"],
      );
      for (const session of projects) {
        if (session.last_run_id) {
          owners[session.last_run_id] = session.labels["a13n.project"];
          wanted.delete(session.last_run_id);
        }
      }
      for (const session of projects) {
        if (!wanted.size) break;
        if (session.run_count < 2) continue;
        const runs = await allPages((cursor) =>
          api
            .GET("/api/v1/runs", {
              params: { query: { session_id: session.id, cursor, limit: 100 } },
              signal,
            })
            .then(data),
        );
        for (const run of runs) {
          owners[run.id] = session.labels["a13n.project"];
          wanted.delete(run.id);
        }
      }
      return owners;
    },
  });
  return useMemo(() => {
    const grouped = new Map<string, Asset[]>();
    for (const asset of images) {
      const id = asset.source?.run_id;
      let project = typeof id === "string" ? ownership.data?.[id] : undefined;
      if (!project && user) {
        try {
          project =
            localStorage.getItem(folderLinkKey(workspace.id, user, asset.id)) ??
            undefined;
        } catch {
          // Run-linked images remain available when browser storage is disabled.
        }
      }
      if (!project) continue;
      const group = grouped.get(project) ?? [];
      group.push(asset);
      grouped.set(project, group);
    }
    for (const group of grouped.values())
      group.sort((a, b) => b.created_at.localeCompare(a.created_at));
    return grouped;
  }, [images, ownership.data, workspace.id, user, assets.dataUpdatedAt]);
}
