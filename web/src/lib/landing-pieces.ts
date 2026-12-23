import type { ImageMetadata } from "astro";
import { getImage } from "astro:assets";

import caballo from "@/assets/landing/caballo-giro.webp";
import camara from "@/assets/landing/camara-giro.webp";
import dormitorio from "@/assets/landing/dormitorio-giro.webp";
import mascara from "@/assets/landing/mascara-giro.webp";
import sillon from "@/assets/landing/sillon-giro.webp";
import type { Campo } from "@/lib/blob-shapes";

/** Piezas de muestra de la landing, una por categoría. */
export interface LandingPiece {
  campo: Campo;
  category: string;
  name: string;
  note: string;
  alt: string;
  /** Hoja de 5 columnas con la pieza en giro. */
  sprite: ImageMetadata;
  /** Tamaño de un cuadro de la hoja. */
  cell: { width: number; height: number };
  frames: number;
  rows: number;
  /** Cuadro inicial en el muro de categorías. */
  wallFrame: number;
  /** Ancho de la pieza dentro de la escena principal. */
  heroWidth: string;
  /** La segunda forma, detrás del campo principal. */
  second: { x: number; y: number; scale: number; rotation: number };
}

/** Lo que necesita la isla del inicio, ya serializable. */
export type HeroPiece = Omit<LandingPiece, "sprite" | "wallFrame" | "alt"> & {
  image: SpriteImage;
};

export interface SpriteImage {
  src: string;
  srcSet: string;
}

export const landingPieces: Record<Campo, LandingPiece> = {
  coleccionables: {
    campo: "coleccionables",
    category: "Coleccionables",
    name: "Cámara de cine de tres lentes",
    note: "Cuerpo metálico con torreta giratoria. Imagen ilustrativa.",
    alt: "Cámara de cine antigua con torreta de tres lentes",
    sprite: camara,
    cell: { width: 605, height: 640 },
    frames: 20,
    rows: 4,
    wallFrame: 7,
    heroWidth: "76%",
    second: { x: 250, y: 210, scale: 0.72, rotation: 1.1 },
  },
  escultura: {
    campo: "escultura",
    category: "Escultura",
    name: "Caballo de porcelana",
    note: "Escultura de mesa sobre base de madera.",
    alt: "Escultura blanca de un caballo que se levanta en dos patas",
    sprite: caballo,
    cell: { width: 452, height: 640 },
    frames: 20,
    rows: 4,
    wallFrame: 12,
    heroWidth: "66%",
    second: { x: -230, y: 230, scale: 0.7, rotation: 0.4 },
  },
  pinturas: {
    campo: "pinturas",
    category: "Pinturas",
    name: "El dormitorio, Vincent van Gogh",
    note: "Óleo sobre tela, 1889. Imagen de muestra del Art Institute of Chicago.",
    alt: "El dormitorio de Vincent van Gogh en un marco dorado tallado",
    sprite: dormitorio,
    cell: { width: 640, height: 602 },
    frames: 20,
    rows: 4,
    wallFrame: 7,
    heroWidth: "74%",
    second: { x: 240, y: -210, scale: 0.72, rotation: 2 },
  },
  artesanias: {
    campo: "artesanias",
    category: "Artesanías",
    name: "Máscara de estilo maya",
    note: "881 piezas de piedra. Ninguna se repite. Obra contemporánea.",
    alt: "Máscara de estilo maya cubierta de mosaico verde",
    sprite: mascara,
    cell: { width: 488, height: 572 },
    frames: 13,
    rows: 3,
    wallFrame: 4,
    heroWidth: "74%",
    second: { x: -250, y: -200, scale: 0.66, rotation: 0 },
  },
  diseno: {
    campo: "diseno",
    category: "Diseño",
    name: "Sillón giratorio de piel y madera",
    note: "Estilo de mediados de siglo, con base metálica. Imagen ilustrativa.",
    alt: "Sillón giratorio de piel café con concha de madera y base metálica",
    sprite: sillon,
    cell: { width: 640, height: 631 },
    frames: 20,
    rows: 4,
    wallFrame: 3,
    heroWidth: "82%",
    second: { x: 270, y: -240, scale: 0.6, rotation: 0 },
  },
};

const SMALL_SPRITE = 1600;

/** Hoja de giro en dos tamaños. Solo en el build. */
export async function spriteImage({
  sprite,
}: LandingPiece): Promise<SpriteImage> {
  const image = await getImage({
    src: sprite,
    widths: [SMALL_SPRITE, sprite.width],
    quality: 85,
  });
  return { src: image.src, srcSet: image.srcSet.attribute };
}

/** Prepara las piezas para la isla del inicio. Solo en el build. */
export function heroPieces(): Promise<HeroPiece[]> {
  return Promise.all(
    Object.values(landingPieces).map(async (piece) => {
      const { sprite, wallFrame, alt, ...rest } = piece;
      return { ...rest, image: await spriteImage(piece) };
    }),
  );
}
