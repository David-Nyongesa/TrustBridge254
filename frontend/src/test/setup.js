import "@testing-library/jest-dom/vitest";
import { cleanup, configure } from "@testing-library/react";
import { afterEach, beforeEach, vi } from "vitest";

// Role queries are slow in jsdom; give async queries room on busy CI machines.
configure({ asyncUtilTimeout: 3000 });

beforeEach(() => {
  // Tests that need the API mock it; anything else must never reach a real server.
  vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("Network disabled in tests"));
  window.scrollTo = vi.fn();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
  document.documentElement.classList.remove("dark");
});
