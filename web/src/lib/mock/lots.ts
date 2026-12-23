import { getPiece, type Piece } from "@/lib/pieces";

/**
 * Resultados simulados de las subastas cerradas. A diferencia de live.ts, el
 * precio final sí va en el HTML: ya no cambia. El contenido de cada pieza vive
 * en src/content/pieces.
 */

export interface ClosedBid {
  bidder: number;
  /** Apodo público; sin él se muestra "Postor 31". */
  nickname?: string;
  time: string;
  amount: number;
}

interface ClosedResult {
  /** El de la pieza. */
  id: number;
  closedAt: Date;
  finalPrice: number;
  /** De la más reciente a la primera; la primera ganó. */
  bids?: ClosedBid[];
}

export type ClosedLot = Omit<ClosedResult, "id"> & { piece: Piece };

/** Piezas por página en el catálogo. */
export const LOTS_PER_PAGE = 24;

/** "06" */
export function lotNumber({ piece }: ClosedLot): string {
  return String(piece.id).padStart(2, "0");
}

const nopal = { bidder: 118, nickname: "nopal_87" };

// Los meses de Date empiezan en 0: 10 es noviembre y 11, diciembre.
/** Del más reciente al más antiguo. */
export const closedResults: ClosedResult[] = [
  {
    id: 6,
    closedAt: new Date(2026, 11, 7, 21, 4),
    finalPrice: 2150,
    bids: [
      { ...nopal, time: "9:03 p.m.", amount: 2150 },
      { bidder: 31, time: "9:03 p.m.", amount: 2100 },
      { ...nopal, time: "9:02 p.m.", amount: 2050 },
      { bidder: 31, time: "9:02 p.m.", amount: 2000 },
      { bidder: 64, time: "9:01 p.m.", amount: 1950 },
      { ...nopal, time: "8:58 p.m.", amount: 1900 },
      { bidder: 31, time: "8:55 p.m.", amount: 1850 },
      { bidder: 7, time: "8:51 p.m.", amount: 1800 },
      { bidder: 64, time: "8:46 p.m.", amount: 1750 },
      { bidder: 7, time: "8:39 p.m.", amount: 1700 },
      { bidder: 52, time: "8:31 p.m.", amount: 1650 },
      { bidder: 7, time: "8:22 p.m.", amount: 1600 },
      { bidder: 52, time: "8:12 p.m.", amount: 1550 },
      { bidder: 31, time: "8:03 p.m.", amount: 1500 },
    ],
  },
  { id: 5, closedAt: new Date(2026, 10, 30), finalPrice: 9400 },
  { id: 4, closedAt: new Date(2026, 10, 23), finalPrice: 3850 },
  { id: 3, closedAt: new Date(2026, 10, 16), finalPrice: 6700 },
  { id: 2, closedAt: new Date(2026, 10, 9), finalPrice: 1900 },
  { id: 1, closedAt: new Date(2026, 10, 2), finalPrice: 2800 },
];

/** Las piezas ya subastadas con su resultado, en el mismo orden. */
export function getClosedLots(): Promise<ClosedLot[]> {
  return Promise.all(
    closedResults.map(async ({ id, ...result }) => ({
      ...result,
      piece: await getPiece(id),
    })),
  );
}
