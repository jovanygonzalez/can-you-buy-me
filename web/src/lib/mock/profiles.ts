import { BIDDER_NUMBER, getAlias } from "@/lib/mock/session";
import type { Bidder } from "@/lib/bidder";
import {
  hasNoHistory,
  type Collection,
  type Crossing,
  type Profile,
} from "@/lib/profile";
import {
  useCurrentAuction,
  type CurrentAuctionState,
} from "@/lib/use-current-auction";
import { isSimulated, readParam } from "@/lib/url-param";

/**
 * Perfiles de ejemplo de /postor, con `?perfil=` y solo en desarrollo. Las piezas
 * son las de src/content/pieces; precios, fechas y pujas son inventados.
 */
const SAMPLE_NAMES = [
  "con-piezas",
  "sin-ganar",
  "sin-pujas",
  "una-pieza",
  "en-vivo",
  "sin-pagina",
  "propio",
  "propio-privado",
  "privado",
] as const;

type SampleName = (typeof SAMPLE_NAMES)[number];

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

/** El tuyo. */
const ownProfile = (): Profile => ({
  bidder: { id: BIDDER_NUMBER, alias: getAlias() ?? "" },
  visibility: "public",
  joinedAt: new Date(2026, 9, 1),
  firstBidAt: CLOSED_AT[1],
  wins: [{ pieceId: 1, amount: 4100, closedAt: CLOSED_AT[1], margin: 200 }],
  lostBids: [],
  habits: {},
});

const PROFILES: Record<SampleName, () => Profile> = {
  "con-piezas": () => ({
    bidder: nopal,
    visibility: "public",
    joinedAt: new Date(2026, 9, 1),
    firstBidAt: CLOSED_AT[1],
    wins: [
      { pieceId: 6, amount: 5200, closedAt: CLOSED_AT[6], margin: 100 },
      { pieceId: 4, amount: 3900, closedAt: CLOSED_AT[4], margin: 200 },
      { pieceId: 3, amount: 6400, closedAt: CLOSED_AT[3], margin: 300 },
      { pieceId: 2, amount: 2900, closedAt: CLOSED_AT[2] },
    ],
    lostBids: [],
    habits: {
      lateWins: { count: 3, total: 4 },
      minimumRaises: { count: 17, total: 21 },
      quickReplySeconds: 40,
    },
  }),
  "sin-ganar": () => ({
    bidder: { id: 21, alias: "marea_21" },
    visibility: "public",
    joinedAt: new Date(2026, 10, 1),
    firstBidAt: CLOSED_AT[3],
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
    habits: {},
  }),
  "sin-pujas": () => ({
    bidder: { id: 214, alias: "" },
    visibility: "public",
    joinedAt: new Date(2026, 11, 1),
    firstBidAt: null,
    wins: [],
    lostBids: [],
    habits: {},
  }),
  "una-pieza": () => ({
    bidder: { id: 31, alias: "" },
    visibility: "public",
    joinedAt: new Date(2026, 10, 1),
    firstBidAt: CLOSED_AT[5],
    wins: [{ pieceId: 5, amount: 7800, closedAt: CLOSED_AT[5], margin: 100 }],
    lostBids: [],
    habits: {},
  }),
  "en-vivo": () => ({
    // Solo ha pujado en la subasta en vivo.
    bidder: { id: 64, alias: "" },
    visibility: "public",
    joinedAt: new Date(2026, 11, 1),
    firstBidAt: new Date(2026, 11, 22),
    wins: [],
    lostBids: [],
    habits: {},
  }),
  "sin-pagina": () => ({
    // Ganó una pieza que no tiene página publicada.
    bidder: { id: 97, alias: "" },
    visibility: "public",
    joinedAt: new Date(2026, 11, 1),
    firstBidAt: new Date(2026, 11, 20),
    wins: [
      {
        pieceId: 99,
        amount: 2400,
        closedAt: new Date(2026, 11, 20),
        margin: 200,
      },
    ],
    lostBids: [],
    habits: {},
  }),
  propio: ownProfile,
  "propio-privado": () => ({ ...ownProfile(), visibility: "onlyYou" }),
  // Lo que manda el backend a quien no es su dueño.
  privado: () => ({
    bidder: nopal,
    visibility: "hidden",
    joinedAt: new Date(0),
    firstBidAt: null,
    wins: [],
    lostBids: [],
    habits: {},
  }),
};

const CROSSINGS: Crossing[] = [
  { pieceId: 6, closedAt: CLOSED_AT[6], yourBid: 5100, theirBid: 5200 },
  { pieceId: 3, closedAt: CLOSED_AT[3], yourBid: 6100, theirBid: 6400 },
  { pieceId: 1, closedAt: CLOSED_AT[1], yourBid: 4100, theirBid: 3900 },
];

const SAMPLE_COLLECTIONS: Collection[] = [
  { bidder: nopal, pieceIds: [6, 4, 3, 2], total: 4 },
  { bidder: { id: 31, alias: "" }, pieceIds: [5], total: 1 },
  { bidder: { id: BIDDER_NUMBER, alias: "" }, pieceIds: [1], total: 1 },
];

/** Los que van ganando la subasta simulada (`?subasta=en-vivo`). */
const LEADERS: SampleName[] = ["con-piezas", "sin-ganar", "privado"];

export interface Sample {
  profile: Profile;
  /** Contra ti, si tienes sesión. */
  crossings: Crossing[];
  /** De otras personas, si el perfil no tiene historial. */
  collections: Collection[];
  leads: boolean;
}

/** El perfil de `?perfil=`; el primero si no es una opción. */
export function readSample(): Sample {
  const name = readParam("perfil", SAMPLE_NAMES, SAMPLE_NAMES[0]);
  const profile = PROFILES[name]();
  return {
    profile,
    crossings: name === "con-piezas" ? CROSSINGS : [],
    collections: hasNoHistory(profile)
      ? SAMPLE_COLLECTIONS.filter(
          ({ bidder }) => bidder.id !== profile.bidder.id,
        )
      : [],
    leads: LEADERS.includes(name),
  };
}

/** La subasta actual, con la persona del perfil al frente si es su caso. */
export function useSampleAuction({
  profile,
  leads,
}: Sample): CurrentAuctionState {
  const auction = useCurrentAuction();
  return leads && isSimulated("subasta") && auction.status === "live"
    ? { ...auction, bidder: profile.bidder }
    : auction;
}
