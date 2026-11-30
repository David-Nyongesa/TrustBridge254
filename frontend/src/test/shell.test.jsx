import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "react-redux";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

import App from "../App";
import { makeStore } from "../store";

function renderAt(path, store = makeStore()) {
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </Provider>,
  );
  return store;
}

describe("app shell", () => {
  it("shows the API as up when /api/health answers", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ status: "ok", database: "ok", timestamp: "2026-11-29T06:30:00Z" }),
    });
    const store = renderAt("/status");

    expect(await screen.findByText("API is up · database ok")).toBeInTheDocument();
    expect(screen.getByText("Checked 29 Nov 2026, 09:30")).toBeInTheDocument();
    expect(store.getState().app.apiStatus).toBe("ok");
  });

  it("explains the problem when the backend is not running", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("Failed to fetch"));
    renderAt("/status");

    expect(await screen.findByRole("alert")).toHaveTextContent("Cannot reach the server");
  });

  it("shows the backend's error message when the API answers with an error", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: false,
      status: 503,
      json: async () => ({ error: { code: 503, message: "Database unavailable" } }),
    });
    renderAt("/status");

    expect(await screen.findByRole("alert")).toHaveTextContent("Database unavailable");
  });

  it("says when the API is up but the database is not", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: false,
      status: 503,
      json: async () => ({ status: "degraded", database: "unavailable" }),
    });
    renderAt("/status");

    expect(await screen.findByRole("alert")).toHaveTextContent("Is PostgreSQL started?");
  });

  it("shows a not-found page for unknown addresses", () => {
    renderAt("/nowhere");

    expect(screen.getByRole("heading", { name: "Page not found" })).toBeInTheDocument();
  });

  it("has links to every section", () => {
    renderAt("/");

    const header = within(screen.getByRole("banner"));
    for (const name of [
      "TrustBridge254 home",
      "Houses",
      "Cars and motorcycles",
      "Sign in",
      "Create account",
    ]) {
      expect(header.getByRole("link", { name })).toBeInTheDocument();
    }
    const footer = within(screen.getByRole("contentinfo"));
    expect(footer.getByRole("link", { name: "System status" })).toHaveAttribute("href", "/status");
    expect(footer.getByRole("link", { name: "Privacy notice" })).toHaveAttribute(
      "href",
      "/privacy",
    );
  });

  it("shows the home page with both ways to start", () => {
    renderAt("/");

    expect(
      screen.getByRole("heading", { name: "Rent a home or a ride anywhere in Kenya" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Find a house" })).toHaveAttribute("href", "/houses");
    expect(screen.getByRole("link", { name: "Hire a car or motorcycle" })).toHaveAttribute(
      "href",
      "/vehicles",
    );
    expect(screen.getByText("Every owner ID-verified")).toBeInTheDocument();
  });

  it("has a tab bar for phones", () => {
    renderAt("/");

    const tabs = within(screen.getByRole("navigation", { name: "Tabs" }));
    expect(tabs.getAllByRole("link").map((link) => link.textContent)).toEqual([
      "Home",
      "Houses",
      "Vehicles",
      "Sign in",
    ]);
  });

  it("switches between light and dark mode and remembers it", async () => {
    renderAt("/");

    await userEvent.click(screen.getByRole("button", { name: "Switch to dark mode" }));

    expect(document.documentElement).toHaveClass("dark");
    expect(localStorage.getItem("tb254.theme")).toBe("dark");
    await userEvent.click(screen.getByRole("button", { name: "Switch to light mode" }));
    expect(document.documentElement).not.toHaveClass("dark");
  });

  it("opens the command palette with Ctrl+K and jumps to a page", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({}),
    });
    renderAt("/");

    await userEvent.keyboard("{Control>}k{/Control}");
    const search = screen.getByRole("combobox", { name: "Search pages and actions" });
    await userEvent.type(search, "privacy");
    expect(screen.getByRole("option")).toHaveTextContent("Privacy notice");
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();

    await userEvent.keyboard("{Control>}k{/Control}");
    await userEvent.type(screen.getByRole("combobox"), "cars");
    await userEvent.keyboard("{Enter}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("heading", { name: "Cars and motorcycles" })).toBeInTheDocument();
  });
});
