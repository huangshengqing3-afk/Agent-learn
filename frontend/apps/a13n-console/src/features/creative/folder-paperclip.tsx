import { createContext, useContext, useLayoutEffect, useRef } from "react";
import { clipWidth, clipHeight, renderPaperclip } from "./paperclip-render";
import styles from "./project-folder.module.css";

export const FolderYaw = createContext(0);

export function ClippedPaperFace() {
  const back = useRef<HTMLCanvasElement>(null);
  const front = useRef<HTMLCanvasElement>(null);
  const yaw = useContext(FolderYaw);
  useLayoutEffect(() => {
    if (typeof ImageData === "undefined") return;
    const rearContext = back.current?.getContext("2d");
    const faceContext = front.current?.getContext("2d");
    if (!rearContext || !faceContext) return;
    const [rearWire, faceWire] = renderPaperclip(yaw);
    rearContext.putImageData(rearWire, 0, 0);
    faceContext.putImageData(faceWire, 0, 0);
  }, [yaw]);
  return (
    <span className={styles.paperFace}>
      <canvas ref={back} width={clipWidth} height={clipHeight} />
      <canvas ref={front} width={clipWidth} height={clipHeight} />
    </span>
  );
}
