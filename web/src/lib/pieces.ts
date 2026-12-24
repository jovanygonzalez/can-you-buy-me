import { getCollection, type CollectionEntry } from "astro:content";

import { currentAuctionIds } from "@/lib/current-auction-ids";
import type { Country } from "@/lib/market";

/**
 * Contenido de las piezas (src/content/pieces). Solo en el build: a las islas
 * se les pasa lo que necesitan, ya preparado.
 */
export type Piece = CollectionEntry<"pieces">["data"] & {
  /** El de la subasta en Postgres y el de /drops/<id>. */
  id: number;
};

export type Photo = Piece["cover"];
export type Fact = NonNullable<Piece["facts"]>[number];
export type Story = NonNullable<Piece["story"]>;
export type CloseUps = NonNullable<Piece["closeUps"]>;
export type Spec = Piece["specs"][number];

/** "07-mascara-maya" → 7 */
function idFromFolder(folder: string): number {
  const id = Number(/^(\d+)-./.exec(folder)?.[1]);
  if (!id) {
    throw new Error(
      `src/content/pieces/${folder}: el nombre debe empezar con el id de la subasta, por ejemplo "07-mascara-maya"`,
    );
  }
  return id;
}

/** Todas las piezas, de la más reciente a la más antigua. */
export async function getPieces(): Promise<Piece[]> {
  const folders = new Map<number, string>();
  const pieces = (await getCollection("pieces")).map((entry) => {
    const id = idFromFolder(entry.id);
    const other = folders.get(id);
    if (other) {
      throw new Error(
        `src/content/pieces: "${other}" y "${entry.id}" usan el mismo id (${id})`,
      );
    }
    folders.set(id, entry.id);
    return { ...entry.data, id };
  });
  return pieces.sort((a, b) => b.id - a.id);
}

export async function getPiece(id: number): Promise<Piece> {
  const piece = (await getPieces()).find((piece) => piece.id === id);
  if (!piece) throw new Error(`Falta la pieza ${id} en src/content/pieces`);
  return piece;
}

/** La pieza que cada país subasta ahora o la siguiente. */
export const getCurrentPiece = (country: Country): Promise<Piece> =>
  getPiece(currentAuctionIds[country]);
