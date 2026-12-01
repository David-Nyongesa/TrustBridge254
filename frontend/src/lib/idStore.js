import { useCallback, useEffect, useState } from "react";

// A list of listing ids kept in localStorage and shared by every component on the page.
export function createIdStore(key, limit = 50) {
  const event = `tb254:${key}`;

  function read() {
    try {
      const ids = JSON.parse(localStorage.getItem(key) || "[]");
      return Array.isArray(ids) ? ids.filter(Number.isInteger) : [];
    } catch {
      return [];
    }
  }

  function write(ids) {
    try {
      localStorage.setItem(key, JSON.stringify(ids.slice(0, limit)));
    } catch {
      return;
    }
    window.dispatchEvent(new Event(event));
  }

  return function useIdStore() {
    const [ids, setIds] = useState(read);

    useEffect(() => {
      const sync = () => setIds(read());
      window.addEventListener(event, sync);
      window.addEventListener("storage", sync);
      return () => {
        window.removeEventListener(event, sync);
        window.removeEventListener("storage", sync);
      };
    }, []);

    const toggle = useCallback((id) => {
      const current = read();
      write(current.includes(id) ? current.filter((x) => x !== id) : [id, ...current]);
    }, []);
    const push = useCallback((id) => write([id, ...read().filter((x) => x !== id)]), []);
    const remove = useCallback((id) => write(read().filter((x) => x !== id)), []);
    const clear = useCallback(() => write([]), []);

    return { ids, has: (id) => ids.includes(id), toggle, push, remove, clear };
  };
}

export const useShortlist = createIdStore("tb254.shortlist");
export const useRecent = createIdStore("tb254.recent", 8);
