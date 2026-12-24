import { useEffect } from "react";

const PROBE_TIMEOUT_MS = 3000;
const PROBE_EVERY_MS = 10_000;

/**
 * Si nuestro sitio estático responde. Con internet pero sin backend, sí: la
 * falla es nuestra. `navigator.onLine` no basta, porque también es true con un
 * wifi que no tiene salida.
 */
export async function siteResponds(): Promise<boolean> {
  if (!navigator.onLine) return false;
  try {
    await fetch("/favicon.svg", {
      method: "HEAD",
      cache: "no-store",
      signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
    });
    return true;
  } catch {
    return false;
  }
}

/** Mientras `offline`, llama a `retry` en cuanto vuelve la conexión. */
export function useRetryOnReconnect(offline: boolean, retry: () => void) {
  useEffect(() => {
    if (!offline) return;
    let active = true;
    const check = async () => {
      if ((await siteResponds()) && active) retry();
    };
    const onOnline = () => void check();
    window.addEventListener("online", onOnline);
    // El evento no llega si el teléfono nunca dejó de creerse conectado.
    const timer = window.setInterval(onOnline, PROBE_EVERY_MS);
    return () => {
      active = false;
      window.removeEventListener("online", onOnline);
      window.clearInterval(timer);
    };
  }, [offline, retry]);
}
