/** Lee un parámetro de la URL; si no es una opción válida usa `fallback`. */
export function readParam<T extends string>(
  name: string,
  options: readonly T[],
  fallback: T,
): T {
  const value = new URLSearchParams(window.location.search).get(name);
  return options.find((option) => option === value) ?? fallback;
}
