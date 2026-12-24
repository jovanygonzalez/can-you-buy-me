/** Lo que el perfil necesita de cada pieza, preparado en postor.astro. */
export interface PieceInfo {
  title: string;
  href: string;
  photo: { src: string; alt: string };
}

export type PieceMap = Record<number, PieceInfo>;
