import { useCallback, useEffect, useRef, useState } from "react";

import { api } from "../api/client";

export default function useResource(path) {
  const [state, setState] = useState({ data: null, error: null, loading: true });
  const latest = useRef(0);

  const load = useCallback(async () => {
    if (!path) return;
    const request = ++latest.current;
    setState((current) => ({ ...current, loading: true, error: null }));
    try {
      const data = await api(path);
      if (request === latest.current) setState({ data, error: null, loading: false });
    } catch (error) {
      if (request === latest.current) setState({ data: null, error, loading: false });
    }
  }, [path]);

  useEffect(() => {
    load();
  }, [load]);

  return { ...state, reload: load, setData: (data) => setState((s) => ({ ...s, data })) };
}
