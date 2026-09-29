import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { QueryClientProvider } from "@tanstack/react-query";
import { App } from "./App";
import { AuthProvider } from "./auth/AuthContext";
import { queryClient } from "./lib/queryClient";

afterEach(() => vi.unstubAllGlobals());

function mount(path: string) {
  // Logged out: the silent refresh on boot gets a 401.
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ error: { code: "unauthorized", message: "No session" } }), { status: 401 })));
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[path]}>
        <AuthProvider><App /></AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("App", () => {
  it("boots logged out and renders the landing page with pricing", async () => {
    mount("/");
    expect(await screen.findByText("Meet new and interesting dogs nearby.")).toBeTruthy();
    expect(screen.getByText("A Plan for Every Dog's Needs")).toBeTruthy();
    expect(screen.getAllByText("Join free").length).toBeGreaterThan(0);
  });

  it("redirects protected screens to login", async () => {
    mount("/discover");
    expect(await screen.findByText("Welcome back 🐾")).toBeTruthy();
  });
});
