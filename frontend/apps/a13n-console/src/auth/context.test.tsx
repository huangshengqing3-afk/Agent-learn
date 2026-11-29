import { render, screen } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, expect, it, vi } from "vitest";
import type { Client } from "../service-client";
import { AuthProvider, useAuth, useClient } from "./context";

afterEach(() => vi.unstubAllGlobals());

it("restores identity during Strict Mode replay and closes the client on unmount", async () => {
  const fetch = vi.fn(async (request: Request) => {
    request.signal.throwIfAborted();
    const path = new URL(request.url).pathname;
    const payload =
      path === "/api/v1/auth/session"
        ? { csrf_token: "test-csrf-token" }
        : path === "/api/v1/organizations"
          ? { items: [] }
          : { id: "usr_test" };
    return Response.json(payload);
  });
  vi.stubGlobal("fetch", fetch);
  let publishedClient: Client | undefined;

  function IdentityStatus() {
    publishedClient = useClient();
    const { data, error } = useAuth();
    return (
      <div role="status">{data ? "Restored" : (error?.name ?? "Loading")}</div>
    );
  }

  const mounted = render(
    <StrictMode>
      <AuthProvider>
        <IdentityStatus />
      </AuthProvider>
    </StrictMode>,
  );

  await screen.findByText("Restored");
  expect(publishedClient).toBeDefined();
  mounted.unmount();
  await Promise.resolve();
  await expect(
    publishedClient!.request("/api/v1/users/me"),
  ).rejects.toMatchObject({
    name: "AbortError",
  });
});
