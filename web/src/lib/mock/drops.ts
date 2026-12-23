import { create } from "@bufbuild/protobuf";
import type { ImageMetadata } from "astro";

import diadema from "@/assets/drops/mascara-maya/diadema.webp";
import sprite from "@/assets/drops/mascara-maya/giro-sprite.webp";
import ojo from "@/assets/drops/mascara-maya/ojo.webp";
import orejera from "@/assets/drops/mascara-maya/orejera.webp";
import perfil from "@/assets/drops/mascara-maya/perfil.webp";
import repisa from "@/assets/drops/mascara-maya/repisa.webp";
import type { CardStyle, Palette } from "@/components/live/card-style";
import { AuctionSchema, type Auction } from "@/lib/grpc/gen/v1/auction_pb";

/**
 * Catálogo simulado. Lo que ya existe en el contrato vive en `auction`; el
 * resto es contenido editorial que el .proto todavía no cubre.
 * Aquí no va el precio ni el estado: ver live.ts.
 */

export interface Photo {
  src: ImageMetadata;
  alt: string;
}

export type FactIcon =
  | "handmade"
  | "size"
  | "display"
  | "painted"
  | "diameter";

export interface Fact {
  icon: FactIcon;
  title: string;
  detail: string;
}

export interface Story {
  title: string;
  body: string;
  photo: Photo;
}

export interface CloseUp {
  title: string;
  body: string;
  photo: Photo;
}

export interface Spec {
  label: string;
  value: string;
}

export interface Drop {
  auction: Auction;
  /** Una línea para el catálogo. */
  summary: string;
  /** Foto recortada para el catálogo. */
  cover: Photo;
  facts: Fact[];
  story: Story;
  closeUps: CloseUp[];
  process: { title: string; paragraphs: string[]; photo: Photo };
  specs: Spec[];
  /** Advertencia propia de la pieza; encabeza "Antes de pujar". */
  disclosure: { title: string; body: string };
  turntable: { frames: ImageMetadata[]; start: number; alt: string };
  card: {
    style: CardStyle;
    palette: Palette;
    texture: ImageMetadata;
    sprite: ImageMetadata;
    /** Índices de `turntable.frames` para el estilo Asomada. */
    peek: { neutral: number; winning: number; outbid: number };
  };
}

// Los nombres giro-00 … giro-12 ordenan los cuadros de izquierda a derecha.
const maskFrames = Object.entries(
  import.meta.glob<{ default: ImageMetadata }>(
    "@/assets/drops/mascara-maya/giro-[0-9]*.webp",
    { eager: true },
  ),
)
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([, image]) => image.default);

export const drops: Drop[] = [
  {
    auction: create(AuctionSchema, {
      id: 7,
      title: "Máscara de estilo maya",
      subtitle: "Artesanía contemporánea, pieza única, condición nueva",
      description:
        "Cada tesela se cortó, se pulió y se asentó a mano sobre una talla de cedro. De cerca es un mosaico; a tres pasos, un rostro que te sostiene la mirada.",
      category: "Artesanías",
      condition: "Nueva",
    }),
    summary: "881 piezas de piedra sobre una talla de cedro. Ninguna se repite.",
    cover: {
      src: maskFrames[4],
      alt: "Máscara de estilo maya con mosaico verde",
    },
    facts: [
      {
        icon: "handmade",
        title: "Hecha a mano",
        detail: "14 semanas de taller",
      },
      { icon: "size", title: "28 × 23 × 14 cm", detail: "2.4 kg" },
      {
        icon: "display",
        title: "Lista para exhibir",
        detail: "Incluye base de acero",
      },
    ],
    story: {
      title: "881 piezas de piedra. Ninguna se repite.",
      body: "Cada tesela se cortó, se pulió y se asentó a mano sobre una talla de cedro. De cerca es un mosaico; a tres pasos, un rostro que te sostiene la mirada.",
      photo: {
        src: repisa,
        alt: "La máscara sobre su base de acero en una repisa de madera, con luz de ventana",
      },
    },
    closeUps: [
      {
        title: "Ojos de concha y obsidiana",
        body: "La pupila está pulida como espejo: refleja la luz del cuarto donde la pongas.",
        photo: { src: ojo, alt: "Acercamiento al ojo de concha y obsidiana" },
      },
      {
        title: "Orejeras de una sola piedra",
        body: "Torneadas en bloque, con cuenta de concha al centro.",
        photo: {
          src: orejera,
          alt: "Acercamiento a la orejera con cuenta clara",
        },
      },
      {
        title: "Diadema de cuentas",
        body: "Diez cuentas y un disco, montados uno por uno.",
        photo: { src: diadema, alt: "Acercamiento a la diadema de cuentas" },
      },
    ],
    process: {
      title: "Del bloque al rostro",
      paragraphs: [
        "Primero se talla el cedro. Después se eligen las piedras por tono, de las más claras en los pómulos a las más oscuras en la sombra de la nariz.",
        "Las teselas más pequeñas van alrededor de los ojos y la boca. Ahí es donde aparece la expresión.",
      ],
      photo: {
        src: perfil,
        alt: "La máscara de perfil, con la nariz y la boca en relieve",
      },
    },
    specs: [
      { label: "Lote", value: "07" },
      { label: "Autor", value: "Taller Ceiba Alta" },
      { label: "Año", value: "2026" },
      { label: "Materiales", value: "Piedra verde, concha, obsidiana y cedro" },
      { label: "Medidas", value: "28 × 23 × 14 cm, sin base" },
      { label: "Edición", value: "Pieza única, firmada al reverso" },
    ],
    disclosure: {
      title: "Es una obra contemporánea",
      body: "No es una pieza arqueológica ni una copia de museo. Llega con certificado del taller.",
    },
    turntable: {
      frames: maskFrames,
      start: 4,
      alt: "Máscara de estilo maya con mosaico verde, vista en giro",
    },
    card: {
      style: "filo",
      palette: "mascara",
      texture: perfil,
      sprite,
      peek: { neutral: 6, winning: 4, outbid: 9 },
    },
  },
];

/** La pieza que se subasta ahora o la siguiente; solo hay una a la vez. */
export const currentDrop = drops[0];
