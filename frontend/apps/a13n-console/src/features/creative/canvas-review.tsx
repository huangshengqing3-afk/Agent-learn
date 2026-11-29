import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { useClient } from "../../auth/context";
import { useWorkspace } from "../../layout/workspace";
import { data, rowTag } from "../../shared/api";
import {
  CONSOLE_SESSION_LABELS,
  conversationKeys,
  isConsoleSession,
  runPath,
} from "../conversations/api";

export function CanvasReview({
  sessionId,
  threadId,
  runId,
  legacyLabels,
}: {
  sessionId: string;
  threadId: string;
  runId: string;
  legacyLabels: Record<string, string>;
}) {
  const client = useClient(),
    { workspace, basePath, can } = useWorkspace(),
    cache = useQueryClient(),
    navigate = useNavigate(),
    { t } = useTranslation();
  const open = useMutation({
    mutationFn: async () => {
      const api = client.workspace(workspace.id);
      const path = { session_id: sessionId };
      let session = data(
        await api.GET("/api/v1/sessions/{session_id}", { params: { path } }),
      );
      // Only repair labels on a legacy Console canvas receipt with matching provenance.
      if (
        can("run") &&
        !session.labels["a13n.console"] &&
        Object.entries(legacyLabels).every(([k, v]) => session.labels[k] === v)
      ) {
        session = data(
          await api.PATCH("/api/v1/sessions/{session_id}", {
            params: { path, header: { "If-Match": rowTag(session) } },
            body: { labels: { ...session.labels, ...CONSOLE_SESSION_LABELS } },
          }),
        );
      }
      if (!isConsoleSession(session))
        throw new Error(t("This session is read-only"));
      cache.setQueryData(
        conversationKeys(workspace.id).session(sessionId),
        session,
      );
      await navigate(
        runPath(
          basePath,
          { session_id: sessionId, thread_id: threadId, run_id: runId },
          "chat",
        ),
      );
    },
  });
  return (
    <>
      <button
        type="button"
        disabled={open.isPending}
        onClick={() => open.mutate()}
      >
        {t("Review request")} ↗
      </button>
      {open.error && <span role="alert">{open.error.message}</span>}
    </>
  );
}
