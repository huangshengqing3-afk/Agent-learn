import {
  cleanup,
  createEvent,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { CreativeCarousel } from "./creative-carousel";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, values?: { name: string }) =>
      values ? key.replace("{{name}}", values.name) : key,
  }),
}));

afterEach(cleanup);

it("tilts the hovered picture without selecting a draft", async () => {
  const choose = vi.fn();
  render(<CreativeCarousel onChoose={choose} />);
  const card = screen.getByRole<HTMLButtonElement>("button", {
    name: "Use creative preset Product detail page",
  });
  vi.spyOn(card, "getBoundingClientRect").mockReturnValue(
    DOMRect.fromRect({ width: 200, height: 280 }),
  );

  const rest = "translateZ(0.00px) rotateX(0.00deg) rotateY(0.00deg)";
  expect(card.textContent).toBe("");
  expect(card.style.transform).toBe(rest);
  fireEvent.pointerMove(card, {
    pointerType: "mouse",
    clientX: 150,
    clientY: 40,
    buttons: 0,
  });
  await waitFor(() => expect(card.style.transform).not.toBe(rest));
  expect(choose).not.toHaveBeenCalled();

  fireEvent.pointerOut(card, {
    pointerType: "mouse",
    relatedTarget: document.body,
  });
  await waitFor(() => expect(card.style.transform).toBe(rest));
});

it("selects on a click with small pointer movement and preserves the draft on a drag", () => {
  const choose = vi.fn();
  render(<CreativeCarousel onChoose={choose} />);
  const card = screen.getByRole("button", {
    name: "Use creative preset Product detail page",
  });
  const next = screen.getByRole("button", {
    name: "Use creative preset Lifestyle product shot",
  });
  const stage = card.closest<HTMLDivElement>(".car-track")!;
  const slot = card.closest<HTMLDivElement>(".car-slot")!;
  const capture = vi.fn();
  Object.defineProperty(stage, "setPointerCapture", { value: capture });
  const pointer = {
    isPrimary: true,
    pointerId: 1,
    pointerType: "mouse",
    clientX: 200,
    clientY: 100,
    button: 0,
    buttons: 1,
  };

  const originalPosition = slot.style.transform;
  fireEvent.pointerDown(card, pointer);
  fireEvent.pointerMove(card, { ...pointer, clientX: 206 });
  expect(slot.style.transform).toBe(originalPosition);
  expect(capture).not.toHaveBeenCalled();
  fireEvent.pointerUp(card, { ...pointer, clientX: 206, buttons: 0 });
  fireEvent.click(card, { detail: 1 });
  expect(choose).toHaveBeenCalledOnce();
  expect(card.getAttribute("aria-current")).toBe("true");

  const down = createEvent.pointerDown(card, pointer);
  fireEvent(card, down);
  const drag = createEvent.pointerMove(card, { ...pointer, clientX: 60 });
  Object.defineProperty(drag, "timeStamp", { value: down.timeStamp + 400 });
  fireEvent(card, drag);
  expect(slot.style.transform).not.toBe(originalPosition);
  expect(capture).toHaveBeenCalledWith(1);
  fireEvent.pointerUp(stage, { ...pointer, clientX: 60, buttons: 0 });
  fireEvent.click(card, { detail: 1 });
  expect(choose).toHaveBeenCalledOnce();
  expect(next.getAttribute("aria-current")).toBe("true");

  fireEvent.pointerDown(next, pointer);
  fireEvent.pointerUp(next, { ...pointer, buttons: 0 });
  fireEvent.click(next, { detail: 1 });
  expect(choose).toHaveBeenCalledTimes(2);
});

it("browses by wheel and keyboard without choosing a preset", () => {
  const choose = vi.fn();
  render(<CreativeCarousel onChoose={choose} />);
  const first = screen.getByRole("button", { name: /Product detail page/ });
  const second = screen.getByRole("button", { name: /Lifestyle product shot/ });
  const third = screen.getByRole("button", { name: /15-second ad script/ });
  fireEvent.wheel(first, { deltaY: 50 });
  fireEvent.wheel(first, { deltaY: 25 });
  expect(second.getAttribute("aria-current")).toBe("true");

  fireEvent.keyDown(second, { key: "ArrowRight" });
  expect(third.getAttribute("aria-current")).toBe("true");
  fireEvent.click(screen.getByRole("button", { name: "Next creative preset" }));
  expect(first.getAttribute("aria-current")).toBe("true");
  expect(choose).not.toHaveBeenCalled();
});
