import { useCallback, useEffect, useRef } from "react";

/** Un temporizador por nombre: volver a programarlo cancela el anterior. */
export function useTimers() {
  const timers = useRef<Record<string, number>>({});

  useEffect(() => {
    const pending = timers.current;
    return () =>
      Object.values(pending).forEach((id) => window.clearTimeout(id));
  }, []);

  return useCallback((name: string, ms: number, run: () => void) => {
    window.clearTimeout(timers.current[name]);
    timers.current[name] = window.setTimeout(run, ms);
  }, []);
}
