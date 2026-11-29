import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
  waitFor,
} from "@testing-library/react";
import {
  MemoryRouter,
  Routes,
  Route,
  useLocation,
  useNavigate,
} from "react-router";
import { afterEach, expect, it, vi } from "vitest";
import { transitionFolderPhotos } from "./folder-transition";
import { MainPage } from "./home";
import { canvasKey, createCanvas, localCanvases } from "./canvas-model";
import { projects } from "./studio-projects";
import { Position } from "@xyflow/react";
import { ApiError } from "../../service-client/errors";

const api = vi.hoisted(() => ({ GET: vi.fn(), POST: vi.fn(), PUT: vi.fn() }));
vi.mock("../../auth/context", () => ({
  useAuth: () => ({ data: { user: { value: { id: "user", name: "Studio User" } } } }),
  useClient: () => ({ workspace: () => api }),
}));
vi.mock("../../layout/workspace", () => ({
  useWorkspace: () => ({
    workspace: { id: "ws" },
    basePath: "/workspace/ws",
    can: () => true,
  }),
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, v?: Record<string, string>) =>
      key.replace(/{{(\w+)}}/g, (_, n) => v?.[n] ?? n),
  }),
}));
const ok = (data: unknown) => ({
  data,
  response: new Response(null, { status: 200 }),
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});
function Destination() {
  const l = useLocation();
  return <output>{l.pathname + l.search}</output>;
}
function open(
  sessions: unknown[] = [],
  agents: { id: string; name: string; source: string; preset_kind?: string }[] = [{ id: "a", name: "Studio", source: "custom" }],
  entry = "/",
  assets: unknown[] = [],
) {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  api.GET.mockImplementation(async (path: string) =>
    path.endsWith("/content") ? ok(new Blob()) : path.includes("/image-jobs/") ? ok({state: "queued"}) : ok({
      items: path === "/api/v1/agents" ? agents : path === "/api/v1/assets" ? assets : sessions,
      next_cursor: null,
    }),
  );
  api.POST.mockResolvedValue(
    ok({
      thread: { id: "thread", session_id: "session" },
      run: { id: "run", thread_id: "thread", session_id: "session" },
    }),
  );
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <MemoryRouter initialEntries={[entry]}>
        <Routes>
          <Route path="/" element={<MainPage />} />
          <Route path="*" element={<Destination />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Message" });
}

it("keeps the same ten folders and cable endpoints through complete turns in both directions", () => {
  const keys = Array.from({ length: 12 }, (_, i) => {
    const doc = createCanvas("", "Project " + i);
    const key = canvasKey("ws", "user", doc.id);
    localStorage.setItem(key, JSON.stringify(doc));
    return key;
  });
  try {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    vi.stubGlobal("matchMedia", () => ({ ...media, matches: true }));
    open();
    const gallery = screen.getByRole("group", { name: "Project gallery" });
    const cards = Array.from(
      gallery.querySelectorAll<HTMLButtonElement>("[data-project]"),
    );
    expect(cards).toHaveLength(10);
    const wires = cards.map((card) =>
      gallery.querySelector(
        '[data-cable="' + card.dataset.project + '"] path',
      )!,
    );
    expect(cards.map((c) => c.getAttribute("aria-label"))).toContain(
      "Create project",
    );
    for (const direction of ["Next", "Previous"]) {
      const move = within(gallery).getByRole("button", { name: direction });
      for (let i = 0; i < cards.length; i++) {
        fireEvent.click(move);
        cards.forEach((card, j) => {
          expect(gallery.contains(card)).toBe(true);
          expect(gallery.contains(wires[j])).toBe(true);
          const d = wires[j].getAttribute("d")!.split(" ");
          expect(Number(d[1])).toBeCloseTo(parseFloat(card.style.left));
          expect(Number(d[2])).toBeCloseTo(parseFloat(card.style.top));
        });
      }
      expect(cards[0].tabIndex).toBe(0);
    }
  } finally {
    keys.forEach((key) => localStorage.removeItem(key));
  }
});

it("opens a separate untitled project immediately from the empty folder", async () => {
  const first = createCanvas("", "Untitled project");
  const key = canvasKey("ws", "user", first.id);
  localStorage.setItem(key, JSON.stringify(first));
  open();
  fireEvent.click(screen.getByRole("button", { name: "Create project" }));
  const path = (await screen.findByRole("status")).textContent ?? "";
  expect(path.startsWith("/workspace/ws/home?canvas=")).toBe(true);
  const id = path.split("canvas=")[1];
  expect(id).not.toBe(first.id);
  expect(
    JSON.parse(localStorage.getItem(canvasKey("ws", "user", id))!).project,
  ).toBe("Untitled project 2");
  expect(screen.queryByRole("dialog")).toBeNull();
  localStorage.removeItem(key);
  localStorage.removeItem(canvasKey("ws", "user", id));
});

it("starts a preset project with its brief and the written instruction, preserving its draft across orbit and blank selections", async () => {
  const input = open();
  expect(
    within(screen.getByRole("group", { name: "Project gallery" })).getAllByRole(
      "button",
      { name: /^View project/ },
    ),
  ).toHaveLength(5);
  expect(
    within(screen.getByRole("group", { name: "Project gallery" })).getByRole(
      "button",
      { name: "Create project" },
    ),
  ).toBeTruthy();
  expect(screen.queryByRole("combobox", { name: "Agent" })).toBeNull();
  expect(screen.queryByRole("group", { name: "Choose a project" })).toBeNull();
  expect(input.placeholder).toBe(projects[0].prompt);
  fireEvent.change(input, { target: { value: "Bring the camera closer" } });
  fireEvent.click(screen.getByRole("button", { name: "Next" }));
  await waitFor(() => expect(input.placeholder).toBe(projects[1].prompt));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(input.value).toBe("");
  fireEvent.change(input, { target: { value: "Hold on the ferry" } });
  fireEvent.click(
    screen.getByRole("button", { name: /Start from a blank project/ }),
  );
  expect(input.placeholder).toBe("What would you like to create?");
  expect(input.value).toBe("");
  fireEvent.click(screen.getByRole("button", { name: "Previous" }));
  await waitFor(() => expect(input.placeholder).toBe(projects[0].prompt));
  expect(input.value).toBe("Bring the camera closer");
  fireEvent.keyDown(input, { key: "Enter", isComposing: true });
  expect(api.POST).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Keep working" }));
  expect((await screen.findByRole("status")).textContent).toContain(
    "/workspace/ws/home?canvas=",
  );
  const [path, req] = api.POST.mock.calls[0];
  expect(path).toBe("/api/v1/threads");
  expect(req.body.session.labels["a13n.project"]).toBe("Salt Line");
  expect(req.body.payload.content[0].text).toContain(
    "A traveller crosses an empty salt flat.",
  );
  expect(req.body.payload.content[0].text).toMatch(/Bring the camera closer$/);
});

it("sends follow-ups to the recent project's thread", async () => {
  const original = createCanvas("First brief", "Night Ferry", {
    sessionId: "session", threadId: "thread", runId: "oldrun",
  });
  const other = createCanvas("Separate brief", "Night Ferry", {
    sessionId: "other", threadId: "other-thread",
  });
  other.editedAt = Date.now() + 1000;
  original.nodes.push({ id:"my-note", type:"card", position:{x:600,y:200}, data:{kind:"note",text:"Keep this note"} });
  for (const board of [original, other])
    localStorage.setItem(canvasKey("ws", "user", board.id), JSON.stringify(board));
  const input = open([
    {
      id: "session",
      title: "My edit",
      origin: { application: "a13n-console" },
      labels: { "a13n.project": "Night Ferry" },
      preview: { agent_id: "prior", thread_id: "thread", run_id: "oldrun" },
    },
  ]);
  fireEvent.click(screen.getByRole("button", { name: "Next" }));
  await screen.findByRole("link", { name: /Open conversation/ });
  expect(
    screen
      .getByRole("link", { name: /Open conversation/ })
      .getAttribute("href"),
  ).toContain("/runs/oldrun?view=chat");
  fireEvent.change(input, { target: { value: "Try another ending" } });
  fireEvent.keyDown(input, { key: "Enter" });
  await waitFor(() => expect(api.POST).toHaveBeenCalledTimes(1));
  expect(api.POST.mock.calls[0]).toEqual([
    "/api/v1/threads/{thread_id}/inbox",
    expect.objectContaining({
      params: expect.objectContaining({ path: { thread_id: "thread" } }),
      body: {
        kind: "message",
        delivery: "next_run",
        agent_id: "prior",
        payload: { content: [{ type: "text", text: "Try another ending" }] },
      },
    }),
  ]);
  expect((await screen.findByRole("status")).textContent).toBe("/workspace/ws/home?canvas=" + original.id);
  const boards = localCanvases("ws", "user");
  expect(boards).toHaveLength(2);
  const saved = boards.find((b) => b.id === original.id)!;
  expect(saved.nodes.slice(0, original.nodes.length)).toEqual(original.nodes);
  expect(saved.edges.slice(0, original.edges.length)).toEqual(original.edges);
  expect(saved.nodes.at(-1)?.data.text).toBe("Try another ending");
  expect(saved.thread?.runId).toBe("run");

});

it("opens the waiting home conversation for review and keeps the follow-up unsent", async () => {
  const labels = { "a13n.project": "Salt Line", "a13n.studio": "home" };
  const input = open([
    { id: "legacy-workflow", labels, preview: {status:"completed", run_id:"unrelated"} },
    { id: "workflow", labels: { ...labels, "a13n.workflow": "agent" }, origin: {application:"a13n-console"}, preview: {status:"completed", run_id:"other"} },
    { id: "home-session", labels, origin: { application: "a13n-console" }, preview: {agent_id:"a", thread_id:"home-thread",run_id:"waiting-run",status:"waiting"} },
  ]);
  expect((await screen.findByRole("link", {name:/Review request/})).getAttribute("href")).toContain("/runs/waiting-run?view=chat");
  fireEvent.change(input, { target: { value: "Please continue" } });
  const send = screen.getByRole<HTMLButtonElement>("button", {name:"Keep working"});
  expect(send.disabled).toBe(true);
  fireEvent.submit(input.closest("form")!);
  expect(api.POST).not.toHaveBeenCalled();
  expect(input.value).toBe("Please continue");
});

it("uses the workspace composer without a selector and accepts dropped images in a multi-agent workspace", async () => {
  vi.stubGlobal("URL", class extends URL {
    static createObjectURL() { return "blob:test"; }
    static revokeObjectURL() {}
  });
  const input = open([], [
    { id: "a", name: "Studio", source: "custom" },
    { id: "b", name: "Designer", source: "custom", preset_kind: "composer" },
  ]);
  expect(screen.queryByRole("button", { name: "Add images" })).toBeNull();
  fireEvent.change(input, { target: { value: "Describe the reference" } });
  const form = input.closest("form")!;
  fireEvent.drop(form, {
    dataTransfer: { files: [new File(["sample"], "frame.png", { type: "image/png" })] },
  });
  const send = within(form).getByRole<HTMLButtonElement>("button", { name: "Keep working" });
  fireEvent.click(await within(form).findByRole("button", { name: /Remove image/ }));
  await waitFor(() => expect(send.disabled).toBe(false));
  fireEvent.click(send);
  await screen.findByRole("status");
  expect(api.POST.mock.calls[0][1].body.agent_id).toBe("b");
});

it("keeps an unsuccessful blank draft and retries the same submission key", async () => {
  const input = open([], undefined, "/?new=1");
  api.POST.mockRejectedValueOnce(new Error("Try again"));
  const send = screen.getByRole<HTMLButtonElement>("button", {
    name: "Keep working",
  });
  expect(send.disabled).toBe(true);
  fireEvent.change(input, { target: { value: "A short film" } });
  await waitFor(() => expect(send.disabled).toBe(false));
  fireEvent.click(send);
  await screen.findByText("Try again");
  expect(input.value).toBe("A short film");
  fireEvent.click(send);
  await screen.findByRole("status");
  expect(api.POST.mock.calls[0]).toEqual(api.POST.mock.calls[1]);
  expect(api.POST.mock.calls[0][1].body.payload.content[0].text).toBe(
    "A short film",
  );
});

it("opens a local canvas from nonblank text without an agent", async () => {
  const input = open([], []);
  await screen.findByRole("link", { name: "Manage agents" });
  const button = screen.getByRole<HTMLButtonElement>("button", {
    name: "Open draft canvas",
  });
  fireEvent.change(input, { target: { value: "   " } });
  expect(button.disabled).toBe(true);
  fireEvent.change(input, { target: { value: "A quiet opening shot" } });
  fireEvent.click(button);
  fireEvent.click(button);
  const destination = (await screen.findByRole("status")).textContent!;
  const id = destination.split("?canvas=")[1];
  const saved = JSON.parse(
    localStorage.getItem(JSON.stringify(["a13n.canvas.v1", "ws", "user", id]))!,
  );
  expect(
    saved.nodes.find((n: { id: string }) => n.id === "brief").data.text,
  ).toBe("A quiet opening shot");
  expect(api.POST).not.toHaveBeenCalled();
});

it("opens the clicked folder's existing canvas directly without running an agent", async () => {
  const board = createCanvas("Keep my edits", "Room Tone");
  const key = canvasKey("ws", "user", board.id);
  localStorage.setItem(key, JSON.stringify(board));
  open();
  fireEvent.click(
    screen.getByRole("button", { name: "View project Room Tone" }),
  );
  expect((await screen.findByRole("status")).textContent).toBe(
    "/workspace/ws/home?canvas=" + board.id,
  );
  expect(JSON.parse(localStorage.getItem(key)!)).toEqual(board);
  expect(api.POST).not.toHaveBeenCalled();
});

it("creates a local canvas on the first folder visit", async () => {
  open();
  fireEvent.click(
    screen.getByRole("button", { name: "View project After Rain" }),
  );
  const id = (await screen.findByRole("status")).textContent!.split(
    "?canvas=",
  )[1];
  const board = JSON.parse(localStorage.getItem(canvasKey("ws", "user", id))!);
  expect(board.project).toBe("After Rain");
  expect(
    board.nodes.find((node: { id: string }) => node.id === "project"),
  ).toBeTruthy();
  expect(api.POST).not.toHaveBeenCalled();
});

it.each(["enter", "return"] as const)(
  "hands off the matching photo after it settles (%s)",
  async (direction) => {
    const source = document.createElement("button");
    const target = document.createElement("div");
    source.innerHTML = '<span data-folder-photo="cover"><img></span>';
    target.innerHTML =
      '<div data-flow-ready><span data-canvas-photo="cover"><img></span></div>';
    const from = source.querySelector("img")!;
    const to = target.querySelector("img")!;
    for (const img of [from, to])
      Object.defineProperty(img, "naturalWidth", { value: 120 });
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) =>
      frames.push(callback),
    );
    let update: (() => void) | undefined;
    let finish!: () => void;
    const finished = new Promise<void>((resolve) => {
      finish = resolve;
    });
    const start = vi.fn((callback: () => void) => {
      update = callback;
      return { finished, skipTransition: vi.fn() };
    });
    Object.defineProperty(document, "startViewTransition", {
      configurable: true,
      value: start,
    });
    try {
      const reveal = vi.fn();
      const cancel = transitionFolderPhotos(source, target, reveal, direction);
      const [oldPhoto, newPhoto] =
        direction === "enter" ? [from, to] : [to, from];
      frames.shift()!(performance.now());
      expect(start).not.toHaveBeenCalled();
      frames.shift()!(performance.now());
      expect(oldPhoto.style.viewTransitionName).toBe("folder-photo-0");
      update!();
      expect(reveal).toHaveBeenCalledOnce();
      expect(newPhoto.style.viewTransitionName).toBe("folder-photo-0");
      expect(oldPhoto.style.viewTransitionName).toBe("");
      cancel();
      finish();
      await finished;
      expect(newPhoto.style.viewTransitionName).toBe("");
    } finally {
      Reflect.deleteProperty(document, "startViewTransition");
    }
  },
);

it.each(["enter", "return"] as const)(
  "keeps a cropped photo inside the canvas transition (%s)",
  (direction) => {
    const folder = document.createElement("button");
    folder.innerHTML = '<span data-folder-photo="a"><img></span>';
    const stage = document.createElement("div");
    stage.innerHTML =
      '<div data-flow-ready><span data-canvas-photo="a"><img></span></div>';
    const canvasPhoto = stage.querySelector("img")!;
    const folderPhoto = folder.querySelector("img")!;
    for (const image of [canvasPhoto, folderPhoto])
      Object.defineProperty(image, "naturalWidth", { value: 120 });
    stage.getBoundingClientRect = () => new DOMRect(232, 8, 800, 600);
    canvasPhoto.getBoundingClientRect = () => new DOMRect(200, 190, 120, 200);
    let frame!: FrameRequestCallback;
    vi.stubGlobal("requestAnimationFrame", (fn: FrameRequestCallback) => {
      frame = fn;
      return 1;
    });
    const reveal = vi.fn();
    Object.defineProperty(document, "startViewTransition", {
      configurable: true,
      value: (update: () => void) => {
        expect(folderPhoto.style.viewTransitionName).toBe("");
        expect(canvasPhoto.style.viewTransitionName).toBe("");
        update();
        return { finished: Promise.resolve() };
      },
    });
    try {
      transitionFolderPhotos(folder, stage, reveal, direction);
      frame(performance.now());
      frame(performance.now());
      expect(reveal).toHaveBeenCalledOnce();
      expect(canvasPhoto.style.viewTransitionName).toBe("");
      expect(folderPhoto.style.viewTransitionName).toBe("");
    } finally {
      Reflect.deleteProperty(document, "startViewTransition");
    }
  },
);

it("keeps a drag in the gallery and opens directly with reduced motion on a later click", async () => {
  const media = window.matchMedia("(prefers-reduced-motion: reduce)");
  vi.stubGlobal("matchMedia", () => ({ ...media, matches: true }));
  const start = vi.fn();
  Object.defineProperty(document, "startViewTransition", {
    configurable: true,
    value: start,
  });
  try {
    const input = open();
    const card = screen.getByRole("button", { name: "View project Room Tone" });
    card.parentElement!.setPointerCapture = vi.fn();
    const pointer = { pointerId: 1, isPrimary: true, button: 0, clientY: 10 };
    fireEvent.pointerDown(card, { ...pointer, clientX: 200 });
    fireEvent.pointerMove(window, { ...pointer, clientX: 80 });
    fireEvent.pointerUp(window, { ...pointer, clientX: 80 });
    fireEvent.click(card, { detail: 1 });
    expect(input.isConnected).toBe(true);
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(card, { detail: 1 });
    expect((await screen.findByRole("status")).textContent).toContain(
      "?canvas=",
    );
    expect(start).not.toHaveBeenCalled();
  } finally {
    Reflect.deleteProperty(document, "startViewTransition");
  }
});

function HistoryBack() {
  const navigate = useNavigate();
  return <button onClick={() => navigate(-1)}>History back</button>;
}

it.each(["toolbar", "history"])(
  "animates the %s return and restores the open folder",
  async (method) => {
    const board = createCanvas("My saved edit", "Room Tone");
    localStorage.setItem(
      canvasKey("ws", "user", board.id),
      JSON.stringify(board),
    );
    api.GET.mockResolvedValue(ok({ items: [], next_cursor: null }));
    const transition = vi.fn((update: () => void) => ({
      finished: Promise.resolve().then(update),
      skipTransition: vi.fn(),
    }));
    Object.defineProperty(document, "startViewTransition", {
      configurable: true,
      value: transition,
    });
    const decoded = vi
      .spyOn(HTMLImageElement.prototype, "naturalWidth", "get")
      .mockReturnValue(128);
    const home = "/workspace/ws/home";
    try {
      render(
        <QueryClientProvider client={new QueryClient()}>
          <MemoryRouter
            initialEntries={[home + "?new=1", home + "?canvas=" + board.id]}
          >
            <MainPage />
            <HistoryBack />
          </MemoryRouter>
        </QueryClientProvider>,
      );
      const back = await screen.findByRole("link", { name: "Main page" }, { timeout: 5000 });
      fireEvent.click(
        method === "toolbar"
          ? back
          : screen.getByRole("button", { name: "History back" }),
      );
      await waitFor(() => expect(transition).toHaveBeenCalledOnce());
      const folder = await screen.findByRole("button", {
        name: "View project Room Tone",
      });
      expect(folder.tabIndex).toBe(0);
      expect(screen.queryByRole("link", { name: "Main page" })).toBeNull();
      expect(
        screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Message" })
          .placeholder,
      ).toBe(projects[2].prompt);
    } finally {
      decoded.mockRestore();
      Reflect.deleteProperty(document, "startViewTransition");
    }
  },
);

it("drops mixed media into a custom project, stacks every file and updates the folder after removal", async () => {
  const board = createCanvas("Perfume after rain. Revision notes.", "Media project");
  const key = canvasKey("ws", "user", board.id);
  localStorage.setItem(key, JSON.stringify(board));
  const files = ["a.jpg", "b.mp4", "c.png", "d.png"].map(
    (name, i) =>
      new File(["example"], name, {
        type: [
          "image/jpeg",
          "application/octet-stream",
          "image/png",
          "image/png",
        ][i],
      }),
  );
  const assets = files.map((f) => ({
    id: f.name,
    name: f.name,
    content_type: f.type,
    version: 1,
    size: f.size,
    source: null,
    retired_at: null,
  }));
  api.GET.mockResolvedValue(ok({ items: [], next_cursor: null }));
  api.POST.mockImplementation(
    async (path: string, req: { body: { file?: File; name?: string } }) =>
      path === "/api/v1/uploads"
        ? ok({ upload_id: req.body.file!.name, filename: req.body.file!.name })
        : ok(assets.find((a) => a.name === req.body.name)),
  );
  const originalURL = URL;
  class BlobURL extends originalURL {
    static createObjectURL() {
      return "blob:media-test";
    }
    static revokeObjectURL() {}
  }
  vi.stubGlobal("URL", BlobURL);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={["/workspace/ws/home?canvas=" + board.id]}>
        <MainPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  const surface = await screen.findByRole("region", { name: "Project canvas" });
  await waitFor(() =>
    expect(surface.hasAttribute("data-flow-ready")).toBe(true),
  );
  const event = new Event("drop", { bubbles: true, cancelable: true });
  Object.defineProperties(event, {
    clientX: { value: 400 },
    clientY: { value: 250 },
    dataTransfer: { value: { types: ["Files"], files } },
  });
  fireEvent(surface, event);
  const saved = () => JSON.parse(localStorage.getItem(key)!);
  await waitFor(() =>
    expect(
      saved().nodes.filter(
        (n: { data: { kind: string } }) => n.data.kind === "media",
      ),
    ).toHaveLength(4),
  );
  expect(
    api.POST.mock.calls.some(
      ([path, request]) =>
        path === "/api/v1/uploads" &&
        request.body.file?.name === "b.mp4" &&
        request.body.file.type === "video/mp4",
    ),
  ).toBe(true);
  expect(surface.querySelectorAll('[data-kind="media"]')).toHaveLength(4);
  const back = () =>
    fireEvent.click(screen.getByRole("link", { name: "Main page" }));
  const folder = () =>
    screen.findByRole("button", { name: "View project Media project" });
  const stack = (el: HTMLElement) =>
    Array.from(
      el.querySelectorAll<HTMLElement>("[data-folder-photo]"),
      (n) => n.dataset.folderPhoto,
    );
  back();
  const initial = await folder();
  expect(initial.textContent).toContain("by Studio User");
  expect(initial.textContent).toContain("Perfume after rain");
  expect(initial.textContent).not.toContain("Revision notes");
  expect(stack(initial)).toEqual(["a.jpg", "b.mp4", "c.png", "d.png"]);
  await waitFor(() => expect(initial.querySelector("video")).toBeTruthy());
  fireEvent.click(initial);
  const surface2 = await screen.findByRole("region", {
    name: "Project canvas",
  });
  const image = await waitFor(() => {
    const el = surface2.querySelector<HTMLElement>(
      '[data-canvas-photo="a.jpg"]',
    );
    expect(el).toBeTruthy();
    return el!;
  });
  fireEvent.keyDown(image.closest(".react-flow__node")!, { key: "Enter" });
  fireEvent.click(await within(image).findByTitle("Remove from canvas"));
  back();
  expect(stack(await folder())).toEqual(["b.mp4", "c.png", "d.png"]);
});

it("opens local repaint on the actual cover of a saved project", async () => {
  const board = createCanvas("draft", "Room Tone");
  const key = canvasKey("ws", "user", board.id);
  localStorage.setItem(key, JSON.stringify(board));
  api.GET.mockResolvedValue(ok({ items: [], next_cursor: null }));
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({})));
  try {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter
          initialEntries={["/workspace/ws/home?canvas=" + board.id]}
        >
          <MainPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    const surface = await screen.findByRole("region", {
      name: "Project canvas",
    });
    const cover = await within(surface).findByAltText("Room Tone");
    fireEvent.click(cover.closest(".react-flow__node")!);
    expect(within(surface).queryByRole("region",{name:"Canvas Agent"})).toBeNull();
    fireEvent.click(within(surface).getByRole("button",{name:"Canvas Agent"}));
    const composer=within(surface).getByRole("region",{name:"Canvas Agent"});
    const message=within(composer).getByRole("textbox",{name:"Message"});
    fireEvent.change(message,{target:{value:"A draft"}});
    fireEvent.click(within(composer).getByRole("button",{name:"Close"}));
    fireEvent.click(within(surface).getByRole("button",{name:"Canvas Agent"}));
    expect(within(surface).getByRole<HTMLTextAreaElement>("textbox",{name:"Message"}).value).toBe("A draft");
    fireEvent.click(within(surface).getByRole("button",{name:"Close"}));
    fireEvent.keyDown(cover.closest(".react-flow__node")!, { key: "Enter" });
    expect(
      await within(cover.closest("article")!).findByText("Creative workflow"),
    ).toBeTruthy();
    fireEvent.doubleClick(cover);
    const dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByRole<HTMLSelectElement>("combobox", {
        name: "Action",
      }).value,
    ).toBe("mask");
    expect(
      within(dialog).getByAltText("Room Tone.webp").getAttribute("src"),
    ).toBe(cover.getAttribute("src"));
    expect(
      within(dialog).getByLabelText("Paint the area to change"),
    ).toBeTruthy();
    expect(api.POST).not.toHaveBeenCalled();
  } finally {
    localStorage.removeItem(key);
  }
});

it("restores an edge-dragged picture inside a narrower canvas without moving its node", async () => {
  const board = createCanvas("draft", "Room Tone");
  const picture = board.nodes[0];
  Object.assign(picture, {
    position: { x: -540, y: 720 },
    width: 184,
    height: 276,
    selected: true,
  });
  board.viewport = { x: 190, y: -40, zoom: 0.5 };
  const key = canvasKey("ws", "user", board.id);
  localStorage.setItem(key, JSON.stringify(board));
  const bounds = vi
    .spyOn(HTMLElement.prototype, "getBoundingClientRect")
    .mockImplementation(() => new DOMRect(240, 8, 720, 430));
  api.GET.mockResolvedValue(ok({ items: [], next_cursor: null }));
  try {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter
          initialEntries={["/workspace/ws/home?canvas=" + board.id]}
        >
          <MainPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    const surface = await screen.findByRole("region", {
      name: "Project canvas",
    });
    await waitFor(() => {
      expect(
        surface.querySelector<HTMLElement>(".react-flow__viewport")?.style
          .transform,
      ).toBe("translate(278px,-76px) scale(0.5)");
    });
    expect(JSON.parse(localStorage.getItem(key)!).nodes[0].position).toEqual(
      picture.position,
    );
  } finally {
    bounds.mockRestore();
    localStorage.removeItem(key);
  }
});

it("appends one image task to the project's most recently edited canvas", async () => {
  const older = createCanvas("Older draft", "Night Ferry");
  const newer = createCanvas("Existing brief", "Night Ferry");
  older.editedAt = 100;
  newer.editedAt = 200;
  const oldKey = canvasKey("ws", "user", older.id);
  const newKey = canvasKey("ws", "user", newer.id);
  localStorage.setItem(newKey, JSON.stringify(newer));
  localStorage.setItem(oldKey, JSON.stringify(older));
  try {
    const input = open([], [], "/?project=Night%20Ferry&mode=image");
    expect(input.placeholder).toBe("Describe the image you want to generate…");
    expect(screen.getByRole<HTMLButtonElement>("button", {name: "Keep working"}).disabled).toBe(true);
    fireEvent.change(input, {target: {value: "  Fog around the ferry  "}});
    fireEvent.submit(input.form!);
    fireEvent.submit(input.form!);
    expect((await screen.findByRole("status")).textContent).toContain("canvas=" + newer.id);
    const saved = JSON.parse(localStorage.getItem(newKey)!);
    expect(saved.nodes.slice(0, -1)).toEqual(newer.nodes);
    expect(saved.nodes.at(-1).data.job).toMatchObject({engine: "glm-image", state: "queued", prompt: "Fog around the ferry"});
    expect(JSON.parse(localStorage.getItem(oldKey)!)).toEqual(older);
    expect(api.POST).not.toHaveBeenCalled();
  } finally {
    localStorage.removeItem(oldKey);
    localStorage.removeItem(newKey);
  }
});

it("attaches library multi-selection and inserts an @ reference at the caret on home", async () => {
  const { default: userEvent } = await import("@testing-library/user-event");
  const user = userEvent.setup();
  const assets = ["image-a", "image-b"].map((id) => ({
    id,
    name: "shot.png",
    content_type: "image/png",
    created_at: "2026-11-29",
    version: 1,
  }));
  const input = open([], undefined, "/", assets);
  expect(screen.queryByRole("button", { name: "Add images" })).toBeNull();
  fireEvent.change(input, { target: { value: "@", selectionStart: 1, selectionEnd: 1 } });
  await user.click(await screen.findByRole("option", { name: "Select from asset library" }));
  const dialog = await screen.findByRole("dialog");
  const choices = await within(dialog).findAllByRole("button", {
    name: /shot.png/,
  });
  await user.click(choices[0]);
  await user.click(choices[1]);
  await user.click(
    within(dialog).getByRole("button", { name: "Insert references (2)" }),
  );
  const trailing = screen.getAllByRole("textbox", { name: "Message" }).at(-1)!;
  fireEvent.change(trailing, {
    target: { value: "Keep  lit", selectionStart: 5, selectionEnd: 5 },
  });
  fireEvent.change(trailing, {
    target: { value: "Keep @sh lit", selectionStart: 8, selectionEnd: 8 },
  });
  const options = await screen.findAllByRole("option", { name: /shot.png/ });
  fireEvent.mouseDown(options[1]);
  fireEvent.click(options[1]);
  await user.click(screen.getByRole("button", { name: "Keep working" }));
  await waitFor(() =>
    expect(
      api.POST.mock.calls.find(([path]) => path === "/api/v1/threads"),
    ).toBeTruthy(),
  );
  const content = api.POST.mock.calls.find(
    ([path]) => path === "/api/v1/threads",
  )![1].body.payload.content;
  expect(content.slice(-5)).toEqual([
    { type: "asset", asset_id: "image-a" },
    { type: "asset", asset_id: "image-b" },
    { type: "text", text: "Keep " },
    { type: "asset", asset_id: "image-b" },
    { type: "text", text: " lit" },
  ]);
});

it("uses explicit canvas picking to reference a preset cover and keeps that attachment after deselection", async () => {
  const { default: userEvent } = await import("@testing-library/user-event");
  const user = userEvent.setup(),
    board = createCanvas("draft", "Room Tone");
  localStorage.setItem(
    canvasKey("ws", "user", board.id),
    JSON.stringify(board),
  );
  api.GET.mockResolvedValue(ok({ items: [], next_cursor: null }));
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={["/workspace/ws/home?canvas=" + board.id]}>
        <MainPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  const surface = await screen.findByRole("region", { name: "Project canvas" });
  const cover = await within(surface).findByAltText("Room Tone");
  await user.click(within(surface).getByRole("button", { name: "Add images" }));
  await user.click(
    await screen.findByRole("menuitem", { name: "Select from canvas" }),
  );
  const bar = within(surface).getByRole("group", {
    name: "Select from canvas",
  });
  fireEvent.click(cover);
  await user.click(
    within(bar).getByRole("button", { name: "Insert references (1)" }),
  );
  const composer = within(surface).getByRole("region", {
    name: "Canvas Agent",
  });
  fireEvent.click(surface.querySelector(".react-flow__pane")!);
  expect(
    within(composer).getByRole("button", { name: "Room Tone" }),
  ).toBeTruthy();
  await user.click(
    within(composer).getByRole("button", { name: /Remove image/ }),
  );
  expect(
    within(composer).queryByRole("button", { name: "Room Tone" }),
  ).toBeNull();
  expect(cover.isConnected).toBe(true);
});

it("keeps each generation composer with its node, keeps notes unwired, and reopens the global composer at the bottom", async () => {
  const board=createCanvas("");
  board.nodes = [
    {id:"words",type:"card",position:{x:0,y:0},data:{kind:"text",text:"Headline"}},
    {id:"music",type:"card",position:{x:350,y:0},data:{kind:"media",medium:"audio",text:""}},
    {id:"memo",type:"card",position:{x:0,y:230},data:{kind:"note",text:"Client note"}},
  ];
  localStorage.setItem(canvasKey("ws","user",board.id),JSON.stringify(board));
  api.GET.mockResolvedValue(ok({items:[],next_cursor:null}));
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter initialEntries={["/workspace/ws/home?canvas="+board.id]}><MainPage/></MemoryRouter></QueryClientProvider>);
  const surface = await screen.findByRole("region",{name:"Project canvas"});
  expect(await within(surface).findByRole("region",{name:"Canvas Agent"})).toBeTruthy();
  const card = (id:string)=>surface.querySelector<HTMLElement>('.react-flow__node[data-id="'+id+'"]')!;
  fireEvent.click(card("words"));
  const words=await within(surface).findByRole("region",{name:"Text Agent"});
  expect(words.closest(".react-flow__node-toolbar")).toBeTruthy();
  fireEvent.change(within(words).getByRole("textbox",{name:"Message"}),{target:{value:"Make this shorter"}});
  fireEvent.click(card("music"));
  const audio=await within(surface).findByRole("region",{name:"Audio Agent"});
  expect(within(audio).getByRole<HTMLTextAreaElement>("textbox",{name:"Message"}).value).toBe("");
  fireEvent.click(card("words"));
  expect(within(await within(surface).findByRole("region",{name:"Text Agent"})).getByRole<HTMLTextAreaElement>("textbox",{name:"Message"}).value).toBe("Make this shorter");
  fireEvent.click(card("memo"));
  expect(card("memo").querySelector(".react-flow__handle")).toBeNull();
  expect(within(surface).queryByRole("region",{name:"Text Agent"})).toBeNull();
  fireEvent.click(within(surface).getByRole("button",{name:"Canvas Agent"}));
  expect(within(surface).getByRole("region",{name:"Canvas Agent"}).closest(".react-flow__node-toolbar")).toBeNull();
});

it("restores a pending GLM image turn into its own node even with the global composer open", async () => {
  const board=createCanvas("");
  const [image,other]=["image1","image2"].map(id=>({id,type:"card" as const,position:{x:0,y:0},data:{kind:"media" as const,medium:"image" as const,text:""}}));
  board.nodes=[image,other];
  board.cardChats={[image.id]:{pending:{id:"ticket",question:{target:"image",engine:"glm-image",model:"glm-image",text:"A red kite",context:"",assets:[]}},turns:[{id:"ticket",model:"glm-image",text:"A red kite"}]}};
  const key=canvasKey("ws","user",board.id);localStorage.setItem(key,JSON.stringify(board));
  const asset={id:"red-kite",content_type:"image/png",name:"Kite.png",version:1};
  api.GET.mockImplementation(async (path:string)=>path.includes("image-jobs")?ok({state:"done",asset}):path.endsWith("/content")?ok(new Blob([],{type:"image/png"})):ok({items:[],next_cursor:null}));
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter initialEntries={["/workspace/ws/home?canvas="+board.id]}><MainPage/></MemoryRouter></QueryClientProvider>);
  await waitFor(()=>{
    const saved=JSON.parse(localStorage.getItem(key)!);
    expect(saved.nodes.find((n: {id:string})=>n.id===image.id).data.asset?.id).toBe("red-kite");
    expect(saved.nodes.find((n: {id:string})=>n.id===other.id).data.asset).toBeUndefined();
    expect(saved.cardChats[image.id].pending).toBeUndefined();
  });
  expect(api.PUT).not.toHaveBeenCalled();
  expect(api.POST).not.toHaveBeenCalled();
});

it("creates a wired image node at a blank drop and sends the upstream text from its chip", async () => {
  const board = createCanvas("芒果角色设计方案\n圆滚滚的黄色芒果");
  const source = board.nodes[0];
  source.width = 220;
  source.height = 140;
  source.handles = [{ id: "out-8", type: "source", position: Position.Right, x: 218, y: 70, width: 4, height: 4 }];
  const key = canvasKey("ws", "user", board.id);
  localStorage.setItem(key, JSON.stringify(board));
  api.GET.mockImplementation(async (path: string) => {
    if (path.includes("/image-jobs/")) throw new ApiError(404, "not_found", "No job", {}, null);
    return ok({ items: [], next_cursor: null });
  });
  api.PUT.mockResolvedValue(ok({ state: "queued" }));
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter initialEntries={["/workspace/ws/home?canvas=" + board.id]}><MainPage /></MemoryRouter></QueryClientProvider>);
  const surface = await screen.findByRole("region", { name: "Project canvas" });
  const pane = surface.querySelector(".react-flow__pane")!;
  const handle = surface.querySelector('[data-handleid="out-8"]')!;
  const oldHitTest = Object.getOwnPropertyDescriptor(document, "elementFromPoint");
  Object.defineProperty(document, "elementFromPoint", {configurable: true, value: () => pane});
  function drag() {
    fireEvent.mouseDown(handle, {button: 0, clientX: 320, clientY: 250});
    fireEvent.mouseMove(document, {buttons: 1, clientX: 620, clientY: 300});
    fireEvent.mouseUp(document, {button: 0, clientX: 620, clientY: 300});
  }
  try {
    drag();
    const menu = await screen.findByRole("menu", {name: "Add node"});
    fireEvent.keyDown(menu, {key: "Escape"});
    await waitFor(() => expect(menu.isConnected).toBe(false));
    expect(JSON.parse(localStorage.getItem(key)!).nodes).toHaveLength(1);
    drag();
    const choices = await screen.findByRole("menu", {name: "Add node"});
    fireEvent.click(within(choices).getByRole("menuitem", {name: /Image/}));
    const composer = await within(surface).findByRole("region", {name: "Image Agent"});
    const controls = within(composer).getByRole("combobox", { name: "Model" }).closest('[data-slot="input-group-addon"]')!;
    expect(within(composer).queryByRole("combobox", { name: "Agent" })).toBeNull();
    expect(controls.contains(within(composer).getByRole("button", { name: "Add images" }))).toBe(true);
    const chip = within(composer).getByRole("group", {name: "Connected materials"});
    expect(within(chip).getByRole("button", {name: /芒果角色设计方案/})).toBeTruthy();
    const saved = JSON.parse(localStorage.getItem(key)!);
    expect(saved.edges).toMatchObject([{source: source.id, sourceHandle: "out-8", target: saved.nodes[1].id, targetHandle: "in-8"}]);
    expect(api.PUT).not.toHaveBeenCalled();
    fireEvent.change(within(composer).getByRole("textbox", { name: "Message" }), { target: { value: "做成白底海报" } });
    fireEvent.click(within(composer).getByRole("button", {name: "Send"}));
    await waitFor(() => expect(api.PUT).toHaveBeenCalledWith("/api/v1/image-jobs/{job_id}", expect.objectContaining({body: {prompt: source.data.text + "\n\n做成白底海报"}})));
  } finally {
    if (oldHitTest) Object.defineProperty(document, "elementFromPoint", oldHitTest);
    else Reflect.deleteProperty(document, "elementFromPoint");
  }
});
