import { clearSession, readSession, saveSession } from "./session";

export const API_URL = (import.meta.env.VITE_API_URL || "http://localhost:5000").replace(/\/$/, "");

export class ApiError extends Error {
  constructor(status, message, details = {}, body = null) {
    super(message);
    this.status = status;
    this.details = details;
    this.body = body;
  }
}

let sessionEnded = () => {};
let refreshing = null;

export function onSessionEnded(handler) {
  sessionEnded = handler;
}

async function send(path, { method, body, token }) {
  const isForm = body instanceof FormData;
  const headers = {};
  if (body && !isForm) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;
  try {
    return await fetch(`${API_URL}${path}`, {
      method,
      headers,
      body: isForm ? body : body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, "Cannot reach the server. Is the backend running?");
  }
}

async function refreshTokens() {
  const { refreshToken } = readSession();
  const response = await send("/api/auth/refresh", { method: "POST", token: refreshToken });
  if (!response.ok) return false;
  saveSession(await response.json());
  return true;
}

export async function api(path, { method = "GET", body } = {}) {
  const { accessToken, refreshToken } = readSession();
  let response = await send(path, { method, body, token: accessToken });

  if (response.status === 401 && refreshToken) {
    // Several requests can expire together; they all wait for one refresh.
    refreshing ??= refreshTokens().finally(() => {
      refreshing = null;
    });
    if (await refreshing) {
      response = await send(path, { method, body, token: readSession().accessToken });
    } else {
      clearSession();
      sessionEnded();
    }
  }

  if (response.status === 204) return null;
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const error = data?.error || {};
    const message = error.message || `Request failed (${response.status})`;
    throw new ApiError(response.status, message, error.details, data);
  }
  return data;
}

function messagesFor(value) {
  if (Array.isArray(value)) return value.join(" ");
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, inner]) => [key, messagesFor(inner)]),
    );
  }
  return value;
}

export function fieldErrors(error) {
  return messagesFor(error?.details || {});
}
