import { create } from "@bufbuild/protobuf";
import type { ImageMetadata } from "astro";

import jarron from "@/assets/drops/jarron-barro/frente.webp";
import diadema from "@/assets/drops/mascara-maya/diadema.webp";
import sprite from "@/assets/drops/mascara-maya/giro-sprite.webp";
import ojo from "@/assets/drops/mascara-maya/ojo.webp";
import orejera from "@/assets/drops/mascara-maya/orejera.webp";
import perfil from "@/assets/drops/mascara-maya/perfil.webp";
import repisa from "@/assets/drops/mascara-maya/repisa.webp";
import type { CardStyle, Palette } from "@/components/live/card-style";
import { AuctionSchema, type Auction } from "@/lib/grpc/gen/v1/auction_pb";
import type { Country } from "@/lib/market";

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
  /** Dónde se subasta: define el idioma de los textos y la moneda. */
  country: Country;
  auction: Auction;
  /** Nombre de la pieza en el selector, en el idioma de cada país. */
  names: Record<Country, string>;
  /** Una línea para el catálogo. */
  summary: string;
  /** Foto recortada para el catálogo. */
  cover: Photo;
  facts: Fact[];
  /** Las secciones que falten no se muestran. */
  story?: Story;
  closeUps?: CloseUp[];
  process?: { title: string; paragraphs: string[]; photo: Photo };
  specs: Spec[];
  /** Advertencia propia de la pieza; encabeza "Antes de pujar". */
  disclosure: { title: string; body: string };
  /** Sin giro se muestra la foto del catálogo. */
  turntable?: { frames: ImageMetadata[]; start: number; alt: string };
  card: {
    style: CardStyle;
    palette: Palette;
    /** Imágenes que piden los estilos Textura, Vitrina y Asomada. */
    art?: {
      texture: ImageMetadata;
      sprite: ImageMetadata;
      peek: {
        neutral: ImageMetadata;
        winning: ImageMetadata;
        outbid: ImageMetadata;
      };
    };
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

const drops: Drop[] = [
  {
    country: "MX",
    names: { MX: "Máscara de estilo maya", BR: "Máscara de estilo maia" },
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
      art: {
        texture: perfil,
        sprite,
        peek: {
          neutral: maskFrames[6],
          winning: maskFrames[4],
          outbid: maskFrames[9],
        },
      },
    },
  },
  {
    country: "BR",
    names: { MX: "Jarrón de barro negro", BR: "Vaso de barro preto" },
    auction: create(AuctionSchema, {
      id: 8,
      title: "Vaso de barro preto",
      subtitle: "Artesanato contemporâneo, peça única, condição nova",
      description: "Barro polido, com uma faixa de losangos em relevo.",
      category: "Artesanato",
      condition: "Nova",
    }),
    summary: "Barro polido, com uma faixa de losangos em relevo.",
    cover: {
      src: jarron,
      alt: "Vaso de barro preto com uma faixa de losangos",
    },
    facts: [
      {
        icon: "handmade",
        title: "Feito à mão",
        detail: "Barro polido, sem esmalte",
      },
      {
        icon: "display",
        title: "Pronto para expor",
        detail: "Fica em pé sem suporte",
      },
    ],
    specs: [
      { label: "Lote", value: "01" },
      { label: "Material", value: "Barro polido" },
      { label: "Decoração", value: "Faixa de losangos em relevo" },
      { label: "Edição", value: "Peça única" },
    ],
    disclosure: {
      title: "É uma peça decorativa",
      body: "O barro polido não é impermeável. Não use com água nem com alimentos.",
    },
    card: { style: "filo", palette: "barro" },
  },
];

export const dropsIn = (country: Country): Drop[] =>
  drops.filter((drop) => drop.country === country);

function currentIn(country: Country): Drop {
  const [drop] = dropsIn(country);
  if (!drop) throw new Error(`Falta la subasta actual de ${country}`);
  return drop;
}

/** La pieza que cada país subasta ahora o la siguiente; una a la vez. */
export const currentDrops: Record<Country, Drop> = {
  MX: currentIn("MX"),
  BR: currentIn("BR"),
};
