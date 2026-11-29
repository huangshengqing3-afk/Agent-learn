import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { useAuth } from "../auth/context";
import {
  canvasKey,
  createCanvas,
  localCanvases,
} from "../features/creative/canvas-model";
import type { Recipe } from "../features/creative/workflow-model";
import { useProjectSettings } from "../features/creative/project-settings";
import { useWorkspace } from "./workspace";

export function useCreateProject(onCreated?: () => void) {
  const { t } = useTranslation();
  const { workspace, basePath, can } = useWorkspace();
  const user = useAuth().data?.user.value.id;
  const settings = useProjectSettings(workspace.id, user);
  const navigate = useNavigate();
  const [createError, setError] = useState("");

  function saveProject(recipe?: Recipe) {
    if (!user || !can("run")) return;
    setError("");
    const base = t("Untitled project");
    const names = new Set(
      localCanvases(workspace.id, user).map((doc) => doc.project),
    );
    for (const alias of settings.values()) if (alias) names.add(alias);
    let name = base;
    for (let i = 2; names.has(name); i++) name = base + " " + i;
    const board = createCanvas(recipe?.prompt ?? "", name);
    if (recipe) board.recipe = recipe;
    try {
      localStorage.setItem(
        canvasKey(workspace.id, user, board.id),
        JSON.stringify(board),
      );
    } catch {
      setError(t("Canvas changes could not be saved"));
      return;
    }
    return board;
  }

  const openCanvas = useCallback(
    (id: string) => {
      void navigate(basePath + "/home?canvas=" + id);
    },
    [basePath, navigate],
  );

  function createProject() {
    const board = saveProject();
    if (!board) return;
    onCreated?.();
    openCanvas(board.id);
  }

  return { createProject, saveProject, openCanvas, createError };
}
