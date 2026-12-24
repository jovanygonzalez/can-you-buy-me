import type { Bidder } from "@/lib/bidder";
import { auctionClient } from "@/lib/grpc";
import { defaultCountry, type Country } from "@/lib/market";
import { getPieces, type Piece } from "@/lib/pieces";

/**
 * Piezas ya vendidas, leídas del backend al construir el sitio: su precio ya no
 * cambia y sí puede ir en el HTML. Una subasta que cierra aparece aquí con el
 * siguiente despliegue. Solo en el build, nunca en una isla.
 */

export interface ClosedBid {
  bidder: Bidder;
  amount: number;
  placedAt: Date;
}

export interface ClosedLot {
  piece: Piece;
  closedAt: Date;
  finalPrice: number;
  /** De la más reciente a la primera; la primera ganó. Nunca está vacía. */
  bids: ClosedBid[];
}

/** Piezas por página en el catálogo. */
export const LOTS_PER_PAGE = 24;

/** Lo más que entrega ListAuctions de una vez. */
const AUCTIONS_PER_REQUEST = 100;
/** Desde aquí son subastas de `make loadtest`. */
const FIRST_LOADTEST_ID = 900_000;
const TIMEOUT_MS = 10_000;

/** "06" */
export function lotNumber({ piece }: ClosedLot): string {
  return String(piece.id).padStart(2, "0");
}

let built: Promise<ClosedLot[]> | undefined;

/**
 * Las piezas vendidas de un país, de la más reciente a la más antigua. Sin
 * backend, el build se detiene para no publicar un catálogo vacío; en
 * desarrollo solo avisa.
 */
export async function getClosedLots(
  country: Country = defaultCountry,
): Promise<ClosedLot[]> {
  const lots = import.meta.env.DEV
    ? await loadLots().catch((error: unknown) => {
        console.warn("Sin piezas vendidas:", error);
        return [];
      })
    : await (built ??= loadLots());
  return lots.filter(({ piece }) => piece.country === country);
}

async function loadLots(): Promise<ClosedLot[]> {
  const pieces = new Map((await getPieces()).map((piece) => [piece.id, piece]));
  const auctions = await fromBackend(listSoldAuctions);

  const missing = auctions.filter(({ id }) => !pieces.has(id));
  if (missing.length > 0) {
    const ids = missing.map(({ id }) => id).join(", ");
    throw new Error(
      `Subastas vendidas sin carpeta en src/content/pieces: ${ids}`,
    );
  }

  const lots = await Promise.all(
    auctions.map(async ({ id, currentHighestBid, endedAtUnix }) => ({
      piece: pieces.get(id)!,
      closedAt: new Date(Number(endedAtUnix) * 1000),
      finalPrice: currentHighestBid,
      bids: await fromBackend(() => listBids(id)),
    })),
  );
  return lots.sort((a, b) => b.closedAt.getTime() - a.closedAt.getTime());
}

async function listSoldAuctions() {
  const auctions = [];
  for (let offset = 0; ; offset += AUCTIONS_PER_REQUEST) {
    const page = await auctionClient.listAuctions(
      { status: "closed", limit: AUCTIONS_PER_REQUEST, offset },
      { timeoutMs: TIMEOUT_MS },
    );
    auctions.push(...page.auctions);
    if (page.auctions.length < AUCTIONS_PER_REQUEST) break;
  }
  // Sin pujas, cerró sin venderse.
  return auctions.filter(
    ({ id, currentHighestBid }) =>
      id < FIRST_LOADTEST_ID && currentHighestBid > 0,
  );
}

async function listBids(auctionId: number): Promise<ClosedBid[]> {
  const { bids } = await auctionClient.listBids(
    { auctionId },
    { timeoutMs: TIMEOUT_MS },
  );
  if (bids.length === 0) {
    throw new Error(
      `la subasta ${auctionId} tiene precio final, pero no pujas`,
    );
  }
  return bids.map(({ bidderId, bidderAlias, amount, placedAtUnixMs }) => ({
    bidder: { id: bidderId, alias: bidderAlias },
    amount,
    placedAt: new Date(Number(placedAtUnixMs)),
  }));
}

async function fromBackend<T>(read: () => Promise<T>): Promise<T> {
  try {
    return await read();
  } catch (error) {
    throw new Error(
      `No se pudieron leer las piezas vendidas. ¿Está encendido el backend (PUBLIC_GRPC_BASE_URL)? ${error}`,
      { cause: error },
    );
  }
}
