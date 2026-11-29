export function canAnimateFolder() {
  return (
    typeof document.startViewTransition === "function" &&
    !window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches
  );
}

// Both scenes stay mounted until the destination photo has settled.
export function transitionFolderPhotos(
  folder: HTMLButtonElement | null,
  canvas: HTMLElement,
  reveal: () => void,
  direction: "enter" | "return",
) {
  let frame = 0;
  let committed = false;
  let cancelled = false;
  let transition: ViewTransition | undefined;
  const marked: HTMLElement[] = [];
  let previousBounds = "";
  const deadline = performance.now() + 1500;

  const clean = () => {
    for (const element of marked)
      element.style.removeProperty("view-transition-name");
  };
  function measure(now: number) {
    const prints = Array.from(
      folder?.querySelectorAll<HTMLElement>("[data-folder-photo]") ?? [],
    ).slice(0, 3);
    const targets = Array.from(
      canvas.querySelectorAll<HTMLElement>("[data-canvas-photo]"),
    );
    const pairs = prints.flatMap((print, index) => {
      const from = print.querySelector<HTMLImageElement | HTMLVideoElement>(
        "img,video",
      );
      const to = targets
        .find(
          (target) => target.dataset.canvasPhoto === print.dataset.folderPhoto,
        )
        ?.querySelector<HTMLImageElement | HTMLVideoElement>("img,video");
      if (
        !from ||
        !to ||
        !(from instanceof HTMLVideoElement
          ? from.videoWidth
          : from.naturalWidth) ||
        !(to instanceof HTMLVideoElement ? to.videoWidth : to.naturalWidth)
      )
        return [];
      return direction === "enter"
        ? [{ from, to, index }]
        : [{ from: to, to: from, index }];
    });
    const bounds = pairs
      .map(({ to }) => {
        const r = to.getBoundingClientRect();
        return [r.x, r.y, r.width, r.height].map(Math.round).join(",");
      })
      .join("|");
    if (
      now < deadline &&
      ((direction === "enter" && !canvas.querySelector("[data-flow-ready]")) ||
        (folder && pairs.length < prints.length) ||
        bounds !== previousBounds)
    ) {
      previousBounds = bounds;
      frame = requestAnimationFrame(measure);
      return;
    }
    // A named snapshot escapes the canvas clip. Leave cropped pictures in
    // the ordinary surface transition instead of flying across the sidebar.
    const pane = canvas.getBoundingClientRect();
    const visiblePairs = pairs.filter(({ from, to }) => {
      const photo = (direction === "enter" ? to : from).getBoundingClientRect();
      return (
        photo.left >= pane.left &&
        photo.right <= pane.right &&
        photo.top >= pane.top &&
        photo.bottom <= pane.bottom
      );
    });
    for (const { from, index } of visiblePairs) {
      from.style.viewTransitionName = `folder-photo-${index}`;
      marked.push(from);
    }
    transition = document.startViewTransition(() => {
      if (cancelled) return;
      for (const { from, to, index } of visiblePairs) {
        from.style.removeProperty("view-transition-name");
        to.style.viewTransitionName = `folder-photo-${index}`;
        marked.push(to);
      }
      committed = true;
      reveal();
    });
    void transition.finished.then(clean, clean);
  }
  frame = requestAnimationFrame(measure);
  return () => {
    cancelled = true;
    cancelAnimationFrame(frame);
    if (!committed) {
      transition?.skipTransition();
      clean();
    }
  };
}
