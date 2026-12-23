import type { Country } from "@/lib/market";
import { closedResults } from "@/lib/mock/lots";
import { getPiece, getPieces, type Piece } from "@/lib/pieces";

/**
 * Qué se subasta, simulado: lo dirá el backend. El contenido de cada pieza
 * vive en src/content/pieces, y el precio y las pujas en live.ts.
 */

/** La pieza que cada país subasta ahora o la siguiente; una a la vez. */
const CURRENT: Record<Country, number> = { MX: 7, BR: 8 };

export const getCurrentPiece = (country: Country): Promise<Piece> =>
  getPiece(CURRENT[country]);

/** Piezas de un país que todavía no se subastan o están en subasta. */
export async function getOpenPieces(country: Country): Promise<Piece[]> {
  const closed = new Set(closedResults.map(({ id }) => id));
  return (await getPieces()).filter(
    (piece) => piece.country === country && !closed.has(piece.id),
  );
}
