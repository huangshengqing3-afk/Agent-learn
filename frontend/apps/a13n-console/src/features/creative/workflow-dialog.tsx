import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Button, Input, Textarea } from "a13n-ui";
import { useAuth, useClient } from "../../auth/context";
import { useWorkspace } from "../../layout/workspace";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "../../shared/dialogs/shadcn-dialog";
import { NativeSelect } from "../../shared/forms/native-select";
import {
  allPages,
  data,
  commandHeaders,
  uploadAsset,
  type Schema,
} from "../../shared/api";
import { useIdempotency } from "../../shared/idempotency";
import { workspaceModelsQuery } from "../models/api";
import { CONSOLE_SESSION_LABELS } from "../conversations/api";
import { prepareConversationAgent } from "../agents/prepare";
import { assetContent, type Asset } from "./asset-media";
import type { CanvasDocument } from "./canvas-model";
import {
  buildGraph,
  localModels,
  queueGraph,
  sendImage,
  videoModel,
} from "./comfy-workflow";
import { WorkflowMask, maskBlob } from "./workflow-mask";
import {
  workflowModes,
  recipeKey,
  saveRecipe,
  type Recipe,
  type WorkflowJob,
  type WorkflowMode,
} from "./workflow-model";

import {
  connectedInputs,
  workflowInputs,
  type WorkflowInput,
} from "./workflow-inputs";

export function WorkflowDialog({
  doc,
  anchor,
  projectImages,
  photoId,
  preset,
  onAccept,
  onClose,
}: {
  doc: CanvasDocument;
  anchor: string;
  projectImages?: Asset[];
  photoId?: string;
  preset?: Recipe;
  onAccept: (job: WorkflowJob, anchor: string) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation(),
    client = useClient(),
    { workspace, can } = useWorkspace(),
    user = useAuth().data?.user.value.id;
  const previousFocus = useRef(document.activeElement);
  const api = client.workspace(workspace.id);
  const inputs = workflowInputs(doc, projectImages);
  const source = inputs.find(
    (input) =>
      input.nodeId === anchor && (!photoId || input.asset?.id === photoId),
  );
  const refs = source ? [source] : connectedInputs(doc, inputs, anchor);
  const imageNodes = inputs.filter((input) => input.kind === "image");
  const [mode, setMode] = useState<WorkflowMode>(
    preset?.mode ?? (source?.kind === "image" ? "variant" : "agent"),
  );
  const [firstId, setFirst] = useState(
    refs.find((input) => input.kind === "image")?.id ?? imageNodes[0]?.id ?? "",
  );
  const [lastId, setLast] = useState("");
  const [prompt, setPrompt] = useState(
    preset?.prompt ??
      doc.nodes.find((n) => n.data.kind === "brief")?.data.text ??
      "",
  );
  const [ratio, setRatio] = useState(preset?.ratio ?? "original");
  const [models, setModels] = useState<Partial<Record<WorkflowMode, string>>>(
    preset?.model ? { [preset.mode]: preset.model } : {},
  );
  const [directions, setDirections] = useState(preset?.directions ?? "");
  const [agentModel, setAgentModel] = useState(preset?.agentModel ?? "");
  const registry = useQuery({
    ...workspaceModelsQuery(client, workspace.id),
    enabled: mode === "agent",
  });
  const [mask, setMask] = useState<HTMLCanvasElement | null>(null);
  const [name, setName] = useState(""),
    [saving, setSaving] = useState(false);
  const [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false);
  const lock = useRef(false),
    idempotency = useIdempotency();
  const first = imageNodes.find((n) => n.id === firstId),
    last = imageNodes.find((n) => n.id === lastId && n !== first);
  const agents = useQuery({
    queryKey: ["agent-picker", workspace.id],
    enabled: mode === "agent",
    queryFn: ({ signal }) =>
      allPages((cursor) =>
        api
          .GET("/api/v1/agents", {
            params: { query: { cursor, limit: 100, archived: false } },
            signal,
          })
          .then(data),
      ),
  });
  const choices = agents.data?.filter((a) => a.preset_kind !== "finding") ?? [];
  const catalog = useQuery({
    queryKey: ["local-comfy-models", mode === "video"],
    enabled: mode !== "agent",
    queryFn: ({ signal }) => localModels(mode === "video", signal),
    retry: false,
  });
  const model =
    models[mode] ??
    (mode === "agent"
      ? choices[0]?.id
      : (catalog.data?.[0] ?? (mode === "video" ? videoModel : ""))) ??
    "";
  const actualRatio =
    mode === "mask"
      ? "original"
      : mode === "video" && ratio === "original"
        ? "16:9"
        : ratio;
  const recipe: Recipe = {
    mode,
    model,
    prompt: prompt.trim(),
    ratio: actualRatio,
    ...(mode === "agent" && agentModel ? { agentModel } : {}),
  };
  function changeMode(value: WorkflowMode) {
    setMode(value);
    setMask(null);
    setError("");
    setNotice("");
  }
  const save = () => {
    if (!user || !name.trim() || !recipe.prompt || !model) return;
    try {
      saveRecipe(recipeKey(workspace.id, user), name, {
        ...recipe,
        ...(mode === "variant" ? { directions } : {}),
      });
      setSaving(false);
      setName("");
      setNotice(t("Saved to My templates"));
    } catch (e) {
      setError(String(e));
    }
  };
  async function inputBlob(input: WorkflowInput) {
    if (input.asset) return assetContent(client, workspace.id, input.asset.id);
    const response = await fetch(input.url);
    if (!response.ok) throw new Error(t("Could not load preview"));
    return response.blob();
  }
  async function submit() {
    if (lock.current || !can("run") || !recipe.prompt || !model) return;
    lock.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const seed = () => crypto.getRandomValues(new Uint32Array(1))[0];
      if (mode === "agent") {
        const agent = choices.find((a) => a.id === model);
        if (!agent) throw new Error(t("Choose an agent"));
        const assetRefs = await Promise.all(
          refs.map(async (input) => {
            if (input.asset) return input.asset.id;
            const blob = await inputBlob(input);
            const file = new File([blob], input.name, { type: blob.type });
            return (
              await uploadAsset(
                client,
                workspace.id,
                file,
                "studio-cover-" + input.name,
              )
            ).id;
          }),
        );
        const body: Schema["NewThread"] = {
          agent_id: agent.id,
          ...(agentModel
            ? { options: { overrides: { model: agentModel } } }
            : {}),
          payload: {
            content: [
              {
                type: "text",
                text:
                  recipe.prompt +
                  (actualRatio === "original"
                    ? ""
                    : "\nAspect ratio: " + actualRatio),
              },
              ...assetRefs.map((id) => ({
                type: "asset" as const,
                asset_id: id,
              })),
            ],
          },
          session: {
            title: recipe.prompt.slice(0, 72),
            origin: { application: "a13n-console", name: "Console" },
            labels: {
              ...CONSOLE_SESSION_LABELS,
              "a13n.studio": "home",
              "a13n.workflow": "agent",
              ...(doc.project ? { "a13n.project": doc.project } : {}),
            },
          },
        };
        await prepareConversationAgent(
          client,
          workspace.id,
          agent,
          can("write"),
        );
        const receipt = data(
          await api.POST("/api/v1/threads", {
            params: { header: commandHeaders(idempotency.forBody(body)) },
            body,
          }),
        );
        const ticket = receipt.run?.id ?? receipt.entry?.id;
        if (!ticket) throw new Error(t("Missing run receipt"));
        onAccept(
          {
            ...recipe,
            sourceIds: [...new Set(refs.map((input) => input.nodeId))],
            seed: 0,
            state: "queued",
            ticket,
            sessionId: receipt.thread.session_id,
            threadId: receipt.thread.id,
            entryId: receipt.run ? undefined : receipt.entry?.id,
          },
          anchor,
        );
      } else {
        if (!can("write") || !first)
          throw new Error(t("Choose a source image"));
        if (mode === "mask" && !mask)
          throw new Error(t("Paint the area to change"));
        const available = await localModels(mode === "video");
        if (!available.includes(model))
          throw new Error(t("The selected model is not installed in ComfyUI"));
        const sendAsset = async (input: WorkflowInput) =>
          sendImage(await inputBlob(input), input.name);
        const filename = await sendAsset(first);
        const extra =
          mode === "mask" && mask
            ? await sendImage(
                await maskBlob(mask, t("Mask export failed")),
                "mask.png",
              )
            : mode === "video" && last
              ? await sendAsset(last)
              : undefined;
        const lines =
          mode === "variant"
            ? directions
                .split("\n")
                .map((s) => s.trim())
                .filter(Boolean)
            : [];
        for (const [index, direction] of (lines.length
          ? lines
          : [""]
        ).entries()) {
          const current = {
              ...recipe,
              prompt: [recipe.prompt, direction].filter(Boolean).join("\n"),
            },
            s = seed();
          const ticket = await queueGraph(
            buildGraph(current, s, filename, extra),
          );
          onAccept(
            {
              ...current,
              seed: s,
              ticket,
              state: "queued",
              sourceIds: [
                first.nodeId,
                ...(mode === "video" && last ? [last.nodeId] : []),
              ],
            },
            first.nodeId,
          );
          if (lines.length) setDirections(lines.slice(index + 1).join("\n"));
        }
      }
      onClose();
    } catch (e) {
      setError(t(e instanceof Error ? e.message : String(e)));
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }
  const selectedAgent = choices.find((a) => a.id === model);
  const eligible =
    !!recipe.prompt &&
    !!model &&
    (mode === "agent"
      ? !!selectedAgent
      : !!first && can("write") && (mode !== "mask" || !!mask));
  const field = "grid gap-1.5 text-[13px] font-medium";
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !lock.current) onClose();
      }}
    >
      <DialogContent
        closeLabel={t("Close")}
        showCloseButton={!busy}
        onCloseAutoFocus={(e) => {
          if (
            previousFocus.current instanceof HTMLElement &&
            previousFocus.current.isConnected
          ) {
            e.preventDefault();
            previousFocus.current.focus();
          }
        }}
      >
        <header className="px-6 pt-6 pb-4">
          <DialogTitle className="text-[17px] leading-tight font-semibold">
            {t("Creative workflow")}
          </DialogTitle>
        </header>
        <div className="min-h-0 overflow-y-auto px-6 pb-5">
          <fieldset disabled={busy} className="grid min-w-0 gap-4 border-0 p-0">
            <label className={field}>
              {t("Action")}
              <NativeSelect
                value={mode}
                onChange={(e) => changeMode(e.target.value as WorkflowMode)}
              >
                {Object.entries(workflowModes).map(([k, label]) => (
                  <option key={k} value={k}>
                    {t(label)}
                  </option>
                ))}
              </NativeSelect>
            </label>
            {mode === "agent" ? (
              <p className="text-xs text-muted-foreground">
                {t("Connected references")} ·{" "}
                {refs
                  .map((n) => n.name)
                  .filter(Boolean)
                  .join("、") || t("Connect a media node to the Agent")}
              </p>
            ) : (
              <>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className={field}>
                    {t(mode === "video" ? "First frame" : "Source image")}
                    <NativeSelect
                      value={firstId}
                      onChange={(e) => {
                        setFirst(e.target.value);
                        setMask(null);
                      }}
                    >
                      <option value="">{t("Choose a source image")}</option>
                      {imageNodes.map((n) => (
                        <option key={n.id} value={n.id}>
                          {n.name}
                        </option>
                      ))}
                    </NativeSelect>
                  </label>
                  {mode === "video" && (
                    <label className={field}>
                      {t("Last frame (optional)")}
                      <NativeSelect
                        value={last?.id ?? ""}
                        onChange={(e) => setLast(e.target.value)}
                      >
                        <option value="">{t("None")}</option>
                        {imageNodes
                          .filter((n) => n.id !== firstId)
                          .map((n) => (
                            <option key={n.id} value={n.id}>
                              {n.name}
                            </option>
                          ))}
                      </NativeSelect>
                    </label>
                  )}
                </div>
                {!imageNodes.length && (
                  <Button size="sm" variant="outline" onClick={onClose}>
                    {t("Return to the canvas to drop an image")}
                  </Button>
                )}
                {mode === "mask" && first && (
                  <WorkflowMask key={first.id} input={first} onMask={setMask} />
                )}
              </>
            )}
            <label className={field}>
              {t(mode === "video" ? "Camera direction" : "Prompt")}
              <Textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                rows={3}
              />
            </label>
            {mode === "variant" && (
              <label className={field}>
                {t("Variant directions (one per line)")}
                <Textarea
                  value={directions}
                  onChange={(e) => setDirections(e.target.value)}
                  placeholder={t("Warm side light\nCool window light")}
                  rows={2}
                />
              </label>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <label className={field}>
                {t(mode === "agent" ? "Agent" : "Local model")}
                {mode === "agent" ? (
                  <NativeSelect
                    value={model}
                    onChange={(e) =>
                      setModels({ ...models, [mode]: e.target.value })
                    }
                  >
                    <option value="">{t("Choose an agent")}</option>
                    {choices.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </NativeSelect>
                ) : (
                  <>
                    <Input
                      value={model}
                      list="workflow-models"
                      placeholder={t("Model filename")}
                      onChange={(e) =>
                        setModels({ ...models, [mode]: e.target.value })
                      }
                    />
                    <datalist id="workflow-models">
                      {catalog.data?.map((m) => (
                        <option key={m} value={m} />
                      ))}
                    </datalist>
                  </>
                )}
              </label>
              <label className={field}>
                {t("Aspect ratio")}
                <NativeSelect
                  disabled={mode === "mask"}
                  value={actualRatio}
                  onChange={(e) => setRatio(e.target.value)}
                >
                  {(mode === "video"
                    ? ["16:9", "9:16", "1:1"]
                    : ["original", "16:9", "9:16", "1:1"]
                  ).map((r) => (
                    <option key={r} value={r}>
                      {r === "original" ? t("Use source ratio") : r}
                    </option>
                  ))}
                </NativeSelect>
              </label>
            </div>
            {mode === "agent" &&
              (agentModel || registry.data?.some((m) => m.enabled)) && (
                <label className={field}>
                  {t("Model")}
                  <NativeSelect
                    value={agentModel}
                    onChange={(e) => setAgentModel(e.target.value)}
                  >
                    <option value="">{t("Agent default")}</option>
                    {registry.data
                      ?.filter((m) => m.enabled)
                      .map((m) => (
                        <option key={m.key} value={m.key}>
                          {m.name}
                        </option>
                      ))}
                  </NativeSelect>
                </label>
              )}
            {mode !== "agent" && catalog.isError && (
              <p role="status" className="text-xs text-muted-foreground">
                {t(
                  "Local ComfyUI is unreachable. Start port 8188 and allow this preview origin.",
                )}{" "}
                <Button
                  variant="link"
                  size="xs"
                  onClick={() => void catalog.refetch()}
                >
                  {t("Retry")}
                </Button>
              </p>
            )}
            {mode !== "agent" && catalog.isSuccess && !catalog.data.length && (
              <p role="status" className="text-xs">
                {t(
                  mode === "video"
                    ? "Install a Wan 2.1 FLF2V model"
                    : "Install a compatible SD checkpoint",
                )}
              </p>
            )}
            {mode === "agent" &&
              (agents.isError || (agents.isSuccess && !choices.length)) && (
                <p role="status">
                  {t(
                    agents.isError
                      ? "Could not load agents"
                      : "Create a workspace Agent to run this workflow",
                  )}
                </p>
              )}
            {saving && (
              <label className={field}>
                {t("Template name")}
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  autoFocus
                />
              </label>
            )}
            {notice && <p role="status">{notice}</p>}
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
          </fieldset>
        </div>
        <footer className="flex flex-wrap justify-end gap-2 border-t border-border bg-muted/50 px-6 py-3">
          <Button
            variant="outline"
            disabled={
              busy || !model || !recipe.prompt || (saving && !name.trim())
            }
            onClick={() => (saving ? save() : setSaving(true))}
          >
            {t(saving ? "Save template" : "Save as template")}
          </Button>
          <Button
            disabled={
              !eligible ||
              busy ||
              (mode !== "agent" && !catalog.data?.includes(model))
            }
            loading={busy}
            onClick={() => void submit()}
          >
            {t("Run workflow")}
          </Button>
        </footer>
      </DialogContent>
    </Dialog>
  );
}
