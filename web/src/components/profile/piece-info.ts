/** Lo que el perfil necesita de cada pieza, preparado en postor.astro. */
export interface PieceInfo {
  title: string;
  href: string;
  photo: { src: string; alt: string };
}

/** Por id. Falta la pieza que todavía no se publica con un despliegue. */
export type PieceMap = Partial<Record<number, PieceInfo>>;

/** "Lote 09" */
export const lotLabel = (pieceId: number) =>
  `Lote ${String(pieceId).padStart(2, "0")}`;
