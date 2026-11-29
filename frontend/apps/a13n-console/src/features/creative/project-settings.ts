import { useMemo, useSyncExternalStore } from "react";
import { canvasKey, galleryChanged, localCanvases } from "./canvas-model";
import { projects } from "./studio-projects";

// Project titles also identify linked sessions and media. Keep display names
// separate so renaming a folder preserves those links.
function settingsKey(workspace: string, user: string) {
  return JSON.stringify(["a13n.project-settings.v1", workspace, user]);
}
function read(workspace: string, user?: string) {
  if (!user) return null;
  try {
    return localStorage.getItem(settingsKey(workspace, user));
  } catch {
    return null;
  }
}
function parse(raw: string | null): Map<string, string | null> {
  return new Map(raw ? JSON.parse(raw) : []);
}
function subscribe(refresh: () => void) {
  window.addEventListener(galleryChanged, refresh);
  window.addEventListener("storage", refresh);
  return () => {
    window.removeEventListener(galleryChanged, refresh);
    window.removeEventListener("storage", refresh);
  };
}
export function useProjectSettings(workspace: string, user?: string) {
  const raw = useSyncExternalStore(
    subscribe,
    () => read(workspace, user),
    () => null,
  );
  return useMemo(() => parse(raw), [raw]);
}
export function changeProject(
  workspace: string,
  user: string,
  project: string,
  name: string | null,
) {
  const key = settingsKey(workspace, user);
  const settings = parse(localStorage.getItem(key));
  const boards = localCanvases(workspace, user).filter(
    (doc) => (doc.project || "Untitled canvas") === project,
  );
  if (name !== null || projects.some((p) => p.title === project))
    settings.set(project, name);
  else settings.delete(project);
  localStorage.setItem(key, JSON.stringify([...settings]));
  if (name === null)
    for (const doc of boards)
      localStorage.removeItem(canvasKey(workspace, user, doc.id));
  window.dispatchEvent(new Event(galleryChanged));
  return boards.map((doc) => doc.id);
}
