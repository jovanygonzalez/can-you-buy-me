/**
 * Estado "en vivo" simulado. Va separado de drops.ts a propósito: el precio y
 * las pujas nunca deben llegar al HTML estático, solo al navegador.
 */

export interface Bid {
  /** Número de postor; `null` si la puja es tuya. */
  bidder: number | null;
  amount: number;
}

/** Momentos de la subasta que se pueden ver con `?momento=`. */
export const MOMENTS = [
  "falta-mucho",
  "ultima-hora",
  "ultimos-2-minutos",
  "cerrada",
  "ganaste",
] as const;

export type Moment = (typeof MOMENTS)[number];

export const DEFAULT_MOMENT: Moment = "ultima-hora";

/** Segundos que faltan para el cierre al abrir la página en cada momento. */
export const SECONDS_LEFT: Record<Moment, number> = {
  "falta-mucho": 11520,
  "ultima-hora": 2530,
  "ultimos-2-minutos": 75,
  cerrada: 0,
  // Cierra a los 3 segundos contigo al frente, para ver la celebración.
  ganaste: 3,
};

const BIDS: Bid[] = [
  { bidder: 118, amount: 4200 },
  { bidder: 52, amount: 4100 },
  { bidder: 118, amount: 4000 },
  { bidder: 7, amount: 3900 },
];

export function initialBids(moment: Moment): Bid[] {
  return moment === "ganaste"
    ? [{ bidder: null, amount: 4300 }, ...BIDS]
    : BIDS;
}

export const RIVAL = { bidder: 52, raise: 100, delayMs: 5000 };
export const CLOSES_AT = "9:00 p.m.";
export const CLOSED_AT = "9:04 p.m.";
