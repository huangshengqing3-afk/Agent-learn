import { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, expect, it, vi } from "vitest";
import { CardChatBox } from "./card-chat-box";
import { beginTurn, emptyCardChat, type CardChat } from "./card-chat";

const api = vi.hoisted(() => ({ GET: vi.fn(), POST: vi.fn(), PATCH: vi.fn() }));
vi.mock("../../auth/context", () => ({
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
  useTranslation: () => ({ t: (key: string) => key }),
}));
const agent = {
  id: "a",
  name: "Studio",
  source: "custom" as const,
  preset_kind: null,
  default_revision_id: "rev",
};
function mount(accepted: boolean) {
  const initial = beginTurn(emptyCardChat, "original-key", {
    agent,
    model: "m",
    text: "First question",
    context: "",
    assets: [],
  });
  if (accepted) {
    initial.threadId = "thread";
    initial.sessionId = "session";
    initial.pending!.runId = "run";
  }
  function Box() {
    const [chat, setChat] = useState<CardChat>(initial);
    return (
      <>
        <CardChatBox
          visible
          title="Agent"
          close={() => {}}
          local={[]}
          pickCanvas={() => {}}
          boardId="board"
          cardId="card"
          chat={chat}
          canSend
          source={{ context: "", assets: [] }}
          update={(_, change) => setChat(change)}
        />
        <output data-testid="pending">{chat.pending?.id ?? "ready"}</output>
      </>
    );
  }
  render(
    <MemoryRouter>
      <QueryClientProvider client={new QueryClient()}>
        <Box />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}
function setupReads(readRun: () => unknown) {
  api.GET.mockImplementation(async (path: string) => {
    if (path === "/api/v1/runs/{run_id}") return { data: readRun() };
    return {
      data: {
        items: path.endsWith("/agents")
          ? [agent]
          : path.endsWith("/models")
            ? [{ key: "m", name: "Model", enabled: true }]
            : [],
        next_cursor: null,
      },
    };
  });
}
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});
it("retries an unacknowledged submission with its original key and then finishes", async () => {
  setupReads(() => ({ status: "completed", output: "Answer" }));
  api.POST.mockRejectedValueOnce(
    new Error("Lost acknowledgement"),
  ).mockResolvedValueOnce({
    data: {
      thread: { id: "thread", session_id: "session" },
      run: { id: "run" },
    },
  });
  mount(false);
  fireEvent.click(await screen.findByRole("button", { name: "Retry" }));
  await screen.findByText("Answer");
  expect(screen.getByTestId("pending").textContent).toBe("ready");
  expect(api.POST).toHaveBeenCalledTimes(2);
  expect(api.POST.mock.calls[0]).toEqual(api.POST.mock.calls[1]);
  expect(api.POST.mock.calls[1][1].params.header["Idempotency-Key"]).toBe(
    "original-key",
  );
});
it("retries only the status read after acknowledgement and lets the user release the composer", async () => {
  setupReads(() => {
    throw new Error("Cannot read status");
  });
  mount(true);
  fireEvent.click(await screen.findByRole("button", { name: "Retry" }));
  const stop = await screen.findByRole<HTMLButtonElement>("button", {
    name: "Stop tracking this turn",
  });
  await waitFor(() => expect(stop.disabled).toBe(false));
  fireEvent.click(stop);
  expect(screen.getByTestId("pending").textContent).toBe("ready");
  expect(screen.getByText("First question")).toBeTruthy();
  expect(api.POST).not.toHaveBeenCalled();
});
