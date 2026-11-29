import {
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { useTranslation } from "react-i18next";
import { AsciiBackground } from "./ascii-background";
import { useCreateProject } from "../../layout/use-create-project";
import { useWorkspace } from "../../layout/workspace";
import { FolderYaw } from "./folder-paperclip";
import { NewProjectFolder, ProjectFolder } from "./project-folder";
import { useProjectImages } from "./project-images";
import { ProjectCables } from "./project-cables";
import { usePosterOrbit } from "./use-poster-orbit";
import { projectLayout } from "./project-scene";
import { createFolderSlot, type StudioProject } from "./studio-projects";
import styles from "./home.module.css";

export function ProjectGallery({
  catalog,
  initialIndex = 0,
  blankStart = false,
  onProjectChange,
  onOpenProject,
}: {
  onOpenProject: (project: StudioProject, button: HTMLButtonElement) => void;
  catalog: StudioProject[];
  initialIndex?: number;
  blankStart?: boolean;
  onProjectChange: (project: StudioProject | undefined) => void;
}) {
  const { t } = useTranslation();
  const { can } = useWorkspace();
  const { saveProject, createError } = useCreateProject();
  const [newFolder, setNewFolder] = useState<{
    name: string;
    enter: () => void;
  } | null>(null);
  const creating = useRef(false);
  const visible = useMemo(
    () => (can("run") ? [...catalog, createFolderSlot] : catalog),
    [catalog, can],
  );
  const createIndex = visible.indexOf(createFolderSlot);
  const start = blankStart && createIndex >= 0 ? createIndex : initialIndex;
  const { belt, phase, settledPhase, step, turnTo } = usePosterOrbit(start);
  const scene = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [active, setActive] = useState<number | null>(null);
  useLayoutEffect(() => {
    const element = scene.current;
    if (!element) return;
    const measure = () => {
      const width = element.clientWidth,
        height = element.clientHeight;
      setSize((previous) =>
        previous.width === width && previous.height === height
          ? previous
          : { width, height },
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  function beginProject(button: HTMLButtonElement) {
    if (creating.current) return;
    const board = saveProject();
    if (!board) return;
    creating.current = true;
    const name = board.project!;
    const enter = () =>
      onOpenProject(
        { ...createFolderSlot, title: name, canvasId: board.id },
        button,
      );
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      enter();
      return;
    }
    turnTo(createIndex, visible.length);
    setNewFolder({ name, enter });
  }
  useLayoutEffect(() => {
    if (!newFolder) return;
    const jacket = scene.current?.querySelector<SVGGElement>(
      "[data-growing-cable]",
    );
    if (!jacket?.animate) {
      newFolder.enter();
      return;
    }
    // The path runs from the folder to the coil. Reveal its last segment first.
    const grow = jacket.animate(
      [
        { strokeDashoffset: "-100", offset: 0 },
        {
          strokeDashoffset: "-100",
          offset: 0.16,
          easing: "cubic-bezier(.35,0,.22,1)",
        },
        { strokeDashoffset: "0", offset: 0.91 },
        { strokeDashoffset: "0", offset: 1 },
      ],
      { duration: 1100, fill: "both" },
    );
    let current = true;
    void grow.finished.then(
      () => {
        if (current) newFolder.enter();
      },
      () => {},
    );
    return () => {
      current = false;
      grow.cancel();
    };
  }, [newFolder]);
  const images = useProjectImages();
  const wrap = (i: number) =>
    ((i % visible.length) + visible.length) % visible.length;
  const count = visible.length;
  const arrangement = useMemo(
    () => projectLayout(size.width, size.height, count, phase),
    [size.width, size.height, count, phase],
  );
  const front = wrap(Math.round(phase));
  const frontProject = front === createIndex ? undefined : visible[front];
  useLayoutEffect(() => {
    const linked = frontProject && images.get(frontProject.title);
    onProjectChange(
      frontProject && linked?.length
        ? { ...frontProject, media: [...(frontProject.media ?? []), ...linked] }
        : frontProject,
    );
  }, [frontProject, images, onProjectChange]);
  return (
    <div
      ref={scene}
      className={styles.projectScene}
      role="group"
      aria-label={t("Project gallery")}
    >
      {createError && <p role="alert">{createError}</p>}
      <ProjectCables
        cards={arrangement}
        createIndex={createIndex}
        connecting={!!newFolder}
        {...size}
        active={active}
        pulse={
          settledPhase === null
            ? null
            : { index: wrap(settledPhase), stop: settledPhase }
        }
        projects={visible}
      />
      <AsciiBackground />
      <div
        className={styles.orbitBelt}
        ref={belt}
        inert={!!newFolder}
        onKeyDown={(e) => {
          if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
          e.preventDefault();
          const index = wrap(step(e.key === "ArrowRight" ? 1 : -1));
          belt.current
            ?.querySelector<HTMLButtonElement>(`[data-project="${index}"]`)
            ?.focus({ preventScroll: true });
        }}
      >
        {visible.map((project, i) => {
          const { title } = project;
          const { x, y, w, depth, yaw, blur, opacity } = arrangement[i];
          const label = project.displayName ?? t(title);
          const files = images.get(title);
          const isCreate = i === createIndex;
          return (
            <button
              type="button"
              aria-label={
                isCreate
                  ? t("Create project")
                  : t("View project {{name}}", { name: label })
              }
              key={project.canvasId ?? title}
              onClick={
                isCreate
                  ? (event) => beginProject(event.currentTarget)
                  : (event) => onOpenProject(project, event.currentTarget)
              }
              data-project={i}
              tabIndex={front === i ? 0 : -1}
              className={styles.projectCard}
              style={
                {
                  left: x,
                  top: y,
                  width: w,
                  zIndex: 2 + Math.round((depth + 1) * 50),
                  opacity,
                  filter: blur > 0.01 ? `blur(${blur}px)` : undefined,
                  "--yaw": yaw + "deg",
                } as CSSProperties
              }
              onPointerEnter={() => setActive(i)}
              onPointerLeave={() => setActive(null)}
              onFocus={() => setActive(i)}
              onBlur={() => setActive(null)}
            >
              <FolderYaw.Provider value={Math.round(yaw / 3) * 3}>
                {isCreate && newFolder ? (
                  <span className={styles.newFolder} role="status">
                    <ProjectFolder
                      project={{ ...createFolderSlot, title: newFolder.name }}
                    />
                  </span>
                ) : isCreate ? (
                  <NewProjectFolder />
                ) : (
                  <ProjectFolder project={project} files={files} />
                )}
              </FolderYaw.Provider>
            </button>
          );
        })}
      </div>
      {([-1, 1] as const).map((direction) => (
        <button
          key={direction}
          type="button"
          className={styles.orbitArrow}
          data-side={direction < 0 ? "left" : "right"}
          aria-label={t(direction < 0 ? "Previous" : "Next")}
          disabled={!!newFolder}
          onClick={() => step(direction)}
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            aria-hidden="true"
          >
            <path d={direction < 0 ? "m14 6-6 6 6 6" : "m10 6 6 6-6 6"} />
          </svg>
        </button>
      ))}
    </div>
  );
}
