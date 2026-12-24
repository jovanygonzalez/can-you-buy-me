/** Lee un parámetro de la URL; si no es una opción válida usa `fallback`. */
export function readParam<T extends string>(
  name: string,
  options: readonly T[],
  fallback: T,
): T {
  const value = new URLSearchParams(window.location.search).get(name);
  return options.find((option) => option === value) ?? fallback;
}

/** En desarrollo, este parámetro pide datos de ejemplo en vez de los reales. */
export function isSimulated(name: string): boolean {
  return (
    import.meta.env.DEV && new URLSearchParams(window.location.search).has(name)
  );
}
