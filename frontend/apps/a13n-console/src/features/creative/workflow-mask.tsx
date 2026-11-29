import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "a13n-ui";
import { AssetMedia } from "./asset-media";

import type { WorkflowInput } from "./workflow-inputs";

export function WorkflowMask({
  input,
  onMask,
}: {
  input: WorkflowInput;
  onMask: (mask: HTMLCanvasElement | null) => void;
}) {
  const { t } = useTranslation();
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [size, setSize] = useState(32);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    onMask(null);
  }, [input.id, onMask]);
  function point(e: React.PointerEvent<HTMLCanvasElement>) {
    const c = e.currentTarget,
      r = c.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) * c.width) / r.width,
      y: ((e.clientY - r.top) * c.height) / r.height,
      width: (size * c.width) / r.width,
    };
  }
  return (
    <div className="grid gap-2">
      <div className="flex justify-center rounded-lg bg-muted py-2">
        <div
          className="relative w-fit [&_img]:block [&_img]:max-h-[30dvh] [&_img]:max-w-full"
          onLoadCapture={(e) => {
            if (e.target instanceof HTMLImageElement && canvas.current) {
              canvas.current.width = e.target.naturalWidth;
              canvas.current.height = e.target.naturalHeight;
              setReady(true);
            }
          }}
        >
          {input.asset ? (
            <AssetMedia asset={input.asset} full />
          ) : (
            <img src={input.url} alt={input.name} draggable={false} />
          )}
          <canvas
            aria-label={t("Paint the area to change")}
            ref={canvas}
            style={{ opacity: 0.65 }}
            className="absolute inset-0 h-full w-full touch-none cursor-crosshair"
            onPointerDown={(e) => {
              if (!ready) return;
              const c = e.currentTarget,
                ctx = c.getContext("2d");
              if (!ctx) return;
              c.setPointerCapture(e.pointerId);
              drawing.current = true;
              const { x, y, width } = point(e);
              ctx.lineWidth = width;
              ctx.strokeStyle = "white";
              ctx.fillStyle = "white";
              ctx.lineCap = "round";
              ctx.lineJoin = "round";
              ctx.beginPath();
              ctx.arc(x, y, width / 2, 0, 2 * Math.PI);
              ctx.fill();
              ctx.beginPath();
              ctx.moveTo(x, y);
              onMask(c);
            }}
            onPointerMove={(e) => {
              if (!drawing.current) return;
              const ctx = e.currentTarget.getContext("2d");
              const { x, y } = point(e);
              ctx?.lineTo(x, y);
              ctx?.stroke();
            }}
            onLostPointerCapture={() => {
              drawing.current = false;
            }}
          />
        </div>
      </div>
      <div className="flex items-center justify-between gap-2">
        <label className="flex items-center gap-2 text-xs">
          {t("Brush size")}
          <input
            type="range"
            min="4"
            max="84"
            value={size}
            onChange={(e) => setSize(+e.target.value)}
          />
        </label>
        <Button
          size="xs"
          variant="ghost"
          onClick={() => {
            const c = canvas.current;
            if (c) c.getContext("2d")?.clearRect(0, 0, c.width, c.height);
            onMask(null);
          }}
        >
          {t("Clear mask")}
        </Button>
      </div>
    </div>
  );
}
export async function maskBlob(
  canvas: HTMLCanvasElement,
  errorMessage: string,
) {
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error(errorMessage))),
      "image/png",
    ),
  );
}
