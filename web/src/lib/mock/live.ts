import type { AuctionProblem } from "@/lib/auction-feed";
import type { Bidder } from "@/lib/bidder";
import type { Bid } from "@/lib/live-auction";
import type { Country } from "@/lib/market";

/**
 * Estado "en vivo" simulado. El precio y las pujas de una subasta abierta nunca
 * deben llegar al HTML estático, solo al navegador.
 */

/** Momentos de la subasta que se pueden ver con `?momento=`. */
export const MOMENTS = [
  "falta-mucho",
  "ultima-hora",
  "ultimos-2-minutos",
  "cerrada",
  "ganaste",
] as const;

/** Valores de `?momento=` en los que no hay precio, y por qué. */
export const FAILED_MOMENTS = {
  "sin-precio": "connection",
  falla: "server",
  "no-existe": "missing",
} as const satisfies Record<string, AuctionProblem>;

export type Moment = (typeof MOMENTS)[number];

export const DEFAULT_MOMENT: Moment = "ultima-hora";

/** Segundos que faltan para el cierre al abrir la página en cada momento. */
const SECONDS_LEFT: Record<Moment, number> = {
  "falta-mucho": 11520,
  "ultima-hora": 2530,
  "ultimos-2-minutos": 75,
  cerrada: 0,
  // Cierra a los 3 segundos contigo al frente, para ver la celebración.
  ganaste: 3,
};

interface AuctionSetup {
  openingAmount: number;
  /** Lo mínimo que debe subir cada puja. */
  minRaise: number;
  totalBids: number;
  /** Quienes siguen peleando la pieza al final. */
  lastBidders: number[];
  /** Quien te supera a los pocos segundos. */
  rival: number;
  /** Segundos que faltan en el momento inicial. */
  secondsLeft: number;
}

/** Subasta simulada de cada país, con montos en su moneda. */
export const SETUPS: Record<Country, AuctionSetup> = {
  MX: {
    openingAmount: 3000,
    minRaise: 100,
    totalBids: 87,
    lastBidders: [7, 118, 52, 118],
    rival: 52,
    secondsLeft: SECONDS_LEFT[DEFAULT_MOMENT],
  },
  BR: {
    openingAmount: 640,
    minRaise: 10,
    totalBids: 60,
    lastBidders: [31, 64, 19, 64],
    rival: 19,
    secondsLeft: 1115,
  },
};

export function secondsLeftIn(country: Country, moment: Moment): number {
  return moment === DEFAULT_MOMENT
    ? SETUPS[country].secondsLeft
    : SECONDS_LEFT[moment];
}

const BIDDERS = [
  7, 31, 52, 118, 64, 12, 203, 88, 45, 150, 19, 97, 176, 33, 71, 140, 5, 112,
  26, 189, 58, 133, 81,
];

/** Los demás pujan con su número. */
const ALIASES: Record<number, string> = {
  52: "nopal_87",
  19: "azul_do_mar",
  7: "Jade_y_obsidiana_mx",
};

export function mockBidder(id: number): Bidder {
  return { id, alias: ALIASES[id] ?? "" };
}

/**
 * Historial inventado pero siempre igual: unos dos días de pujas, cada vez más
 * seguidas. De la más reciente a la más antigua.
 */
function bidHistory(country: Country, now: number): Bid[] {
  const { openingAmount, minRaise, totalBids, lastBidders } = SETUPS[country];
  const bids: Bid[] = [];
  let amount = openingAmount;
  let seed = 11;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };

  for (let i = 0; i < totalBids; i++) {
    const remaining = totalBids - 1 - i;
    let bidder: number;
    if (i < BIDDERS.length) {
      bidder = BIDDERS[i];
    } else if (remaining < lastBidders.length) {
      bidder = lastBidders[lastBidders.length - 1 - remaining];
    } else {
      // Hacia el final solo quedan los primeros siete.
      const active = i > 55 ? 7 : BIDDERS.length;
      bidder = BIDDERS[Math.floor(random() * active)];
    }
    // Nadie se supera a sí mismo.
    if (bidder === bids[0]?.bidder?.id) {
      bidder = BIDDERS[(BIDDERS.indexOf(bidder) + 1) % BIDDERS.length];
    }
    if (i > 0) amount += i % 10 === 5 && i < 80 ? 2 * minRaise : minRaise;

    const age =
      (remaining / (totalBids - 1)) ** 1.7 * 171_000_000 +
      remaining * 55_000 +
      40_000;
    bids.unshift({
      bidder: mockBidder(bidder),
      amount,
      placedAt: Math.round(now - age),
    });
  }
  return bids;
}

export function initialBids(country: Country, moment: Moment): Bid[] {
  const now = Date.now();
  const bids = bidHistory(country, now);
  if (moment !== "ganaste") return bids;
  return [
    {
      bidder: null,
      amount: bids[0].amount + SETUPS[country].minRaise,
      placedAt: now,
    },
    ...bids,
  ];
}

/** Lo que tarda el rival en superar tu puja. */
export const RIVAL_DELAY_MS = 5000;
