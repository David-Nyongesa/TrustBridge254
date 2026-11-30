import { render, screen } from "@testing-library/react";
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

    for (const name of ["Home", "Houses", "Cars and motorcycles", "System status"]) {
      expect(screen.getByRole("link", { name })).toBeInTheDocument();
    }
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

  it("opens and closes the phone menu", async () => {
    renderAt("/");
    const button = screen.getByRole("button", { name: "Menu" });

    expect(button).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(button);
    expect(screen.getByRole("button", { name: "Close" })).toHaveAttribute("aria-expanded", "true");
    await userEvent.click(screen.getByRole("link", { name: "Houses" }));
    expect(screen.getByRole("button", { name: "Menu" })).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByRole("heading", { name: "Houses" })).toBeInTheDocument();
  });
});
