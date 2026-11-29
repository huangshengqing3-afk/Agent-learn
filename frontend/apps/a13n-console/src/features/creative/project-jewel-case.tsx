import type { CSSProperties } from "react";
import type { StudioProject } from "./studio-projects";
import { useAcrylicFilters } from "./case-optics/acrylic";
import lidLeft from "./case-optics/lid-left.webp";
import lidRight from "./case-optics/lid-right.webp";
import trayLeft from "./case-optics/tray-left.webp";
import trayRight from "./case-optics/tray-right.webp";
import styles from "./project-jewel-case.module.css";

export function ProjectJewelCase({
  project,
  open = false,
}: {
  project: StudioProject;
  open?: boolean;
}) {
  const { definitions, trayFilter, lidFilter } = useAcrylicFilters();
  return (
    <span
      className={open ? styles.openStage : styles.closedStage}
      aria-hidden="true"
      style={
        {
          "--lid-left": `url("${lidLeft}")`,
          "--lid-right": `url("${lidRight}")`,
          "--tray-left": `url("${trayLeft}")`,
          "--tray-right": `url("${trayRight}")`,
          "--disc-ink": project.signalColor,
          "--tray-optics": trayFilter,
          "--lid-optics": lidFilter,
        } as CSSProperties
      }
    >
      {definitions}
      <span className={styles.box}>
        <span className={styles.tray}>
          <span className={styles.trayContents}>
            <span className={styles.disc}>
              <span className={styles.hub} />
            </span>
          </span>
          <span className={styles.traySurface} />
        </span>
        <span className={styles.wall} />
        <span className={styles.lid}>
          <span className={styles.booklet}>
            <img src={project.cover} draggable={false} alt="" />
          </span>
          {open && (
            <span className={styles.insideBooklet}>
              <img src={project.cover} draggable={false} alt="" />
            </span>
          )}
          <span className={styles.lidSurface} />
        </span>
      </span>
    </span>
  );
}
