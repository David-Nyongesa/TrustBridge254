const ACCESS = "tb254.access";
const REFRESH = "tb254.refresh";

function storage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function readSession() {
  const store = storage();
  return {
    accessToken: store?.getItem(ACCESS) ?? null,
    refreshToken: store?.getItem(REFRESH) ?? null,
  };
}

export function hasSession() {
  return Boolean(readSession().refreshToken);
}

export function saveSession({ access_token, refresh_token }) {
  const store = storage();
  store?.setItem(ACCESS, access_token);
  store?.setItem(REFRESH, refresh_token);
}

export function clearSession() {
  const store = storage();
  store?.removeItem(ACCESS);
  store?.removeItem(REFRESH);
}
