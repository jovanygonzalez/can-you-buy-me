/** Íconos disponibles para los datos destacados de una pieza. */
export const FACT_ICONS = [
  "handmade",
  "size",
  "display",
  "painted",
  "diameter",
] as const;

export type FactIcon = (typeof FACT_ICONS)[number];
