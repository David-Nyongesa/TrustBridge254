const listeners = new Set();
let nextId = 1;

export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function show(tone, message, options = {}) {
  const item = { id: nextId++, tone, message, duration: options.duration ?? 4000 };
  for (const listener of listeners) listener(item);
  return item.id;
}

export const toast = {
  success: (message, options) => show("success", message, options),
  error: (message, options) => show("error", message, options),
  info: (message, options) => show("info", message, options),
};
