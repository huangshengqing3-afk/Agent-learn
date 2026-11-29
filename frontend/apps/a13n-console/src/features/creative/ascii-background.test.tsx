import { fireEvent, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { AsciiBackground } from "./ascii-background";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function drawingContext() {
  return {
    clearRect: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    beginPath: vi.fn(),
    rect: vi.fn(),
    clip: vi.fn(),
    fillRect: vi.fn(),
    drawImage: vi.fn(),
    fillText: vi.fn(),
    setTransform: vi.fn(),
  };
}

it("fills the canvas, responds to the pointer, and settles back to the static field", () => {
  const staticField = drawingContext();
  const display = drawingContext();
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
    function (this: HTMLCanvasElement) {
      return (this.hasAttribute("aria-hidden")
        ? display
        : staticField) as unknown as CanvasRenderingContext2D;
    },
  );
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(480);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(600);
  const frames = new Map<number, FrameRequestCallback>();
  let nextFrame = 0;
  let time = 0;
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    frames.set(++nextFrame, callback);
    return nextFrame;
  });
  vi.stubGlobal("cancelAnimationFrame", (id: number) => frames.delete(id));
  function advance() {
    const callbacks = [...frames.values()];
    frames.clear();
    time += 16;
    for (const callback of callbacks) callback(time);
  }

  const { container } = render(
    <div>
      <AsciiBackground />
    </div>,
  );
  const home = container.firstElementChild!;
  const canvas = home.querySelector("canvas")!;
  const marks = staticField.fillText.mock.calls;
  expect(marks.length).toBeGreaterThan(1000);
  expect(marks.every(([text]) => /^[!-~]$/.test(text))).toBe(true);
  expect(marks.some(([text]) => text === "@")).toBe(true);
  expect(staticField.fillRect).not.toHaveBeenCalled();
  expect(staticField.drawImage).not.toHaveBeenCalled();
  expect(display.drawImage).toHaveBeenLastCalledWith(
    expect.any(HTMLCanvasElement),
    0,
    0,
    480,
    600,
  );
  expect(canvas.getAttribute("aria-hidden")).toBe("true");
  expect(frames.size).toBe(0);

  fireEvent.pointerMove(home, {
    clientX: 240,
    clientY: 420,
    pointerType: "touch",
  });
  expect(frames.size).toBe(0);

  fireEvent.pointerMove(home, {
    clientX: 240,
    clientY: 420,
    pointerType: "mouse",
  });
  advance();
  const resting = new Set(marks.map(([char, x, y]) => [char, x, y].join(",")));
  expect(
    display.fillText.mock.calls.some((args) => !resting.has(args.join(","))),
  ).toBe(true);

  fireEvent.pointerLeave(home);
  for (let i = 0; i < 60 && frames.size; i++) advance();
  expect(frames.size).toBe(0);
  expect(display.clearRect).toHaveBeenLastCalledWith(0, 0, 480, 600);
});
