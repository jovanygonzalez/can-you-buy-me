const loading = new Map<string, Promise<void>>();

/** Carga un script externo una sola vez. Si falla, se puede reintentar. */
export function loadScript(src: string): Promise<void> {
  const current = loading.get(src);
  if (current) return current;

  const promise = new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      loading.delete(src);
      script.remove();
      reject(new Error(`Could not load ${src}`));
    };
    document.head.appendChild(script);
  });
  loading.set(src, promise);
  return promise;
}
