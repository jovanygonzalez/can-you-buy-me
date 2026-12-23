/**
 * Estado "en vivo" simulado. Va separado de drops.ts a propósito: el precio y
 * las pujas nunca deben llegar al HTML estático, solo al navegador.
 */

export interface Bid {
  /** Número de postor; `null` si la puja es tuya. */
  bidder: number | null;
  amount: number;
  /** Momento de la puja, en ms desde epoch. */
  placedAt: number;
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

/** Lo mínimo que debe subir cada puja. */
export const MIN_RAISE = 100;

const OPENING_AMOUNT = 3000;
const TOTAL_BIDS = 87;
const BIDDERS = [
  7, 31, 52, 118, 64, 12, 203, 88, 45, 150, 19, 97, 176, 33, 71, 140, 5, 112,
  26, 189, 58, 133, 81,
];
/** Quienes siguen peleando la pieza al final. */
const LAST_BIDDERS = [7, 118, 52, 118];

/**
 * Historial inventado pero siempre igual: unos dos días de pujas, cada vez más
 * seguidas. De la más reciente a la más antigua.
 */
function bidHistory(now: number): Bid[] {
  const bids: Bid[] = [];
  let amount = OPENING_AMOUNT;
  let seed = 11;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };

  for (let i = 0; i < TOTAL_BIDS; i++) {
    const remaining = TOTAL_BIDS - 1 - i;
    let bidder: number;
    if (i < BIDDERS.length) {
      bidder = BIDDERS[i];
    } else if (remaining < LAST_BIDDERS.length) {
      bidder = LAST_BIDDERS[LAST_BIDDERS.length - 1 - remaining];
    } else {
      // Hacia el final solo quedan los primeros siete.
      const active = i > 55 ? 7 : BIDDERS.length;
      bidder = BIDDERS[Math.floor(random() * active)];
    }
    // Nadie se supera a sí mismo.
    if (bidder === bids[0]?.bidder) {
      bidder = BIDDERS[(BIDDERS.indexOf(bidder) + 1) % BIDDERS.length];
    }
    if (i > 0) amount += i % 10 === 5 && i < 80 ? 2 * MIN_RAISE : MIN_RAISE;

    const age =
      (remaining / (TOTAL_BIDS - 1)) ** 1.7 * 171_000_000 +
      remaining * 55_000 +
      40_000;
    bids.unshift({ bidder, amount, placedAt: Math.round(now - age) });
  }
  return bids;
}

export function initialBids(moment: Moment): Bid[] {
  const now = Date.now();
  const bids = bidHistory(now);
  if (moment !== "ganaste") return bids;
  return [
    { bidder: null, amount: bids[0].amount + MIN_RAISE, placedAt: now },
    ...bids,
  ];
}

export const RIVAL = { bidder: 52, raise: 100, delayMs: 5000 };
export const CLOSES_AT = "9:00 p.m.";
export const CLOSED_AT = "9:04 p.m.";
