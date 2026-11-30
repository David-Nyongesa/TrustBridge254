import { render } from "@testing-library/react";
import { Provider } from "react-redux";
import { MemoryRouter } from "react-router-dom";
import { vi } from "vitest";

import App from "../App";
import { makeStore } from "../store";

export const LANDLORD = {
  id: 1,
  full_name: "Wanjiku Mwangi",
  email: "wanjiku@test.com",
  phone: "254711000001",
  role: "landlord",
  kyc_status: "not_started",
  email_verified: true,
  phone_verified: true,
  payout_phone: null,
  marketing_opt_in: false,
  permissions: ["can_list_properties", "can_rent", "can_submit_identity"],
};

export function userWith(changes) {
  return { ...LANDLORD, ...changes };
}

function reply(status, body) {
  return { ok: status < 400, status, json: async () => body };
}

/**
 * Replaces fetch with a fake API. `routes` maps "METHOD /path" (query string optional) to
 * `{ status, body }`, a list of those for successive calls, or a function of the request.
 */
export function mockApi(routes) {
  const calls = [];
  calls.api = () => calls.filter((call) => !call.path.startsWith("/api/me/notifications"));

  function answer(url, method, rawBody, headers) {
    const path = url.replace(/^https?:\/\/[^/]+/, "");
    const body = typeof rawBody === "string" ? JSON.parse(rawBody) : (rawBody ?? null);
    const request = { method, path, body, headers };
    calls.push(request);
    let route = routes[`${method} ${path}`] ?? routes[`${method} ${path.split("?")[0]}`];
    if (Array.isArray(route)) route = route.length > 1 ? route.shift() : route[0];
    if (typeof route === "function") route = route(request);
    if (!route) return reply(404, { error: { message: `No mock for ${method} ${path}` } });
    return reply(route.status ?? 200, route.body ?? {});
  }

  vi.spyOn(globalThis, "fetch").mockImplementation(async (url, options = {}) =>
    answer(url, options.method || "GET", options.body, options.headers || {}),
  );

  class FakeUpload {
    open(method, url) {
      Object.assign(this, { method, url, headers: {}, upload: {} });
    }
    setRequestHeader(name, value) {
      this.headers[name] = value;
    }
    async send(body) {
      const response = answer(this.url, this.method, body, this.headers);
      this.upload.onprogress?.({ lengthComputable: true, loaded: 1, total: 2 });
      this.status = response.status;
      this.responseText = JSON.stringify(await response.json());
      this.onload();
    }
  }
  vi.stubGlobal("XMLHttpRequest", FakeUpload);
  return calls;
}

export function signIn(user = LANDLORD, routes = {}) {
  localStorage.setItem("tb254.access", "access-1");
  localStorage.setItem("tb254.refresh", "refresh-1");
  return mockApi({
    "GET /api/me": { body: user },
    "GET /api/me/notifications": { body: { unread: 0, items: [] } },
    ...routes,
  });
}

export function renderAt(path, store = makeStore()) {
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </Provider>,
  );
  return store;
}
