import type { Bidder } from "@/lib/bidder";
import { BIDDER_NUMBER, getAlias } from "@/lib/mock/session";
import {
  useCurrentAuction,
  type CurrentAuctionState,
} from "@/lib/use-current-auction";

/**
 * Perfiles públicos simulados de /postor. El .proto todavía no los cubre. Las
 * piezas son las de src/content/pieces; precios, fechas y pujas son inventados.
 * El perfil no muestra nombre real, ciudad ni total gastado.
 */

/** Una pieza ganada. */
export interface Win {
  pieceId: number;
  amount: number;
  closedAt: Date;
  /** Cuánto más ofreció que el segundo lugar. */
  margin: number;
}

/** Una pieza por la que pujó y ganó alguien más. */
export interface LostBid {
  pieceId: number;
  closedAt: Date;
  lastBid: number;
  finalPrice: number;
  winner: Bidder;
}

/** Una pieza por la que pujaron los dos y ganó uno de ustedes. */
export interface Crossing {
  pieceId: number;
  closedAt: Date;
  yourBid: number;
  theirBid: number;
}

export interface Habit {
  kind: "timing" | "raise" | "reply";
  title: string;
  detail: string;
}

export interface Profile {
  bidder: Bidder;
  joinedAt: Date;
  /** De la más reciente a la más antigua, igual que las demás listas. */
  wins: Win[];
  lostBids: LostBid[];
  crossings: Crossing[];
  /** Vacío si todavía hay pocas pujas para decir algo confiable. */
  habits: Habit[];
  /** Va ganando la subasta simulada (`?subasta=en-vivo`). */
  leadsMockAuction?: boolean;
}

// Los meses de Date empiezan en 0: 9 es octubre y 11, diciembre.
const CLOSED_AT: Record<number, Date> = {
  1: new Date(2026, 9, 28),
  2: new Date(2026, 10, 4),
  3: new Date(2026, 10, 14),
  4: new Date(2026, 10, 23),
  5: new Date(2026, 10, 30),
  6: new Date(2026, 11, 7),
};

// El mismo número que en la subasta simulada (lib/mock/live.ts).
const nopal: Bidder = { id: 52, alias: "nopal_87" };

const PROFILES: Profile[] = [
  {
    bidder: nopal,
    joinedAt: new Date(2026, 9, 1),
    leadsMockAuction: true,
    wins: [
      { pieceId: 6, amount: 5200, closedAt: CLOSED_AT[6], margin: 100 },
      { pieceId: 4, amount: 3900, closedAt: CLOSED_AT[4], margin: 200 },
      { pieceId: 3, amount: 6400, closedAt: CLOSED_AT[3], margin: 300 },
      { pieceId: 2, amount: 2900, closedAt: CLOSED_AT[2], margin: 100 },
    ],
    lostBids: [],
    crossings: [
      { pieceId: 6, closedAt: CLOSED_AT[6], yourBid: 5100, theirBid: 5200 },
      { pieceId: 3, closedAt: CLOSED_AT[3], yourBid: 6100, theirBid: 6400 },
      { pieceId: 1, closedAt: CLOSED_AT[1], yourBid: 4100, theirBid: 3900 },
    ],
    habits: [
      {
        kind: "timing",
        title: "Espera al final",
        detail:
          "Ganó 3 de sus 4 piezas con una puja en los últimos dos minutos.",
      },
      {
        kind: "raise",
        title: "Sube de poco en poco",
        detail: "17 de sus 21 pujas fueron por el monto mínimo.",
      },
      {
        kind: "reply",
        title: "Contesta rápido",
        detail: "Tarda 40 segundos en promedio en volver a pujar.",
      },
    ],
  },
  {
    bidder: { id: 21, alias: "marea_21" },
    joinedAt: new Date(2026, 10, 1),
    leadsMockAuction: true,
    wins: [],
    lostBids: [
      {
        pieceId: 5,
        closedAt: CLOSED_AT[5],
        lastBid: 7700,
        finalPrice: 7800,
        winner: { id: 31, alias: "" },
      },
      {
        pieceId: 4,
        closedAt: CLOSED_AT[4],
        lastBid: 3700,
        finalPrice: 3900,
        winner: nopal,
      },
      {
        pieceId: 3,
        closedAt: CLOSED_AT[3],
        lastBid: 5800,
        finalPrice: 6400,
        winner: nopal,
      },
    ],
    crossings: [],
    habits: [],
  },
  {
    bidder: { id: 214, alias: "" },
    joinedAt: new Date(2026, 11, 1),
    wins: [],
    lostBids: [],
    crossings: [],
    habits: [],
  },
  {
    bidder: { id: 31, alias: "" },
    joinedAt: new Date(2026, 10, 1),
    wins: [{ pieceId: 5, amount: 7800, closedAt: CLOSED_AT[5], margin: 100 }],
    lostBids: [],
    crossings: [],
    habits: [],
  },
];

const DEFAULT_BIDDER = nopal.id;

/** Tu propio perfil, como lo ven los demás. */
function ownProfile(): Profile {
  return {
    bidder: { id: BIDDER_NUMBER, alias: getAlias() ?? "" },
    joinedAt: new Date(2026, 9, 1),
    wins: [{ pieceId: 1, amount: 4100, closedAt: CLOSED_AT[1], margin: 200 }],
    lostBids: [],
    crossings: [],
    habits: [],
  };
}

/** El perfil de `?id=`; null si no existe. Sin `id`, el de nopal_87. */
export function readProfile(): Profile | null {
  const param = new URLSearchParams(window.location.search).get("id");
  const id = param === null ? DEFAULT_BIDDER : Number(param);
  if (id === BIDDER_NUMBER) return ownProfile();
  return PROFILES.find(({ bidder }) => bidder.id === id) ?? null;
}

export interface Collection {
  bidder: Bidder | "me";
  pieceIds: number[];
}

/** Quienes ya ganaron piezas, para el perfil de quien no ha pujado. */
export function otherCollections(signedIn: boolean): Collection[] {
  const others: Collection[] = PROFILES.filter(
    ({ wins }) => wins.length > 0,
  ).map(({ bidder, wins }) => ({
    bidder,
    pieceIds: wins.map(({ pieceId }) => pieceId),
  }));
  return signedIn ? [...others, { bidder: "me", pieceIds: [1] }] : others;
}

/**
 * La subasta actual. Con `?subasta=en-vivo`, los perfiles marcados con
 * `leadsMockAuction` van ganando, para poder ver ese estado.
 */
export function useProfileAuction(
  profile: Profile | null,
): CurrentAuctionState {
  const auction = useCurrentAuction();
  const simulated =
    import.meta.env.DEV &&
    new URLSearchParams(window.location.search).has("subasta");
  return simulated && auction.status === "live" && profile?.leadsMockAuction
    ? { ...auction, bidder: profile.bidder }
    : auction;
}
