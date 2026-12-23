import { create } from "@bufbuild/protobuf";

import casco from "@/assets/drops/casco-moto/frente.webp";
import jarron from "@/assets/drops/jarron-barro/frente.webp";
import luchador from "@/assets/drops/mascara-luchador/frente.webp";
import platoBorde from "@/assets/drops/plato-talavera/borde.webp";
import platoCentro from "@/assets/drops/plato-talavera/centro.webp";
import platoFondo from "@/assets/drops/plato-talavera/fondo.webp";
import plato from "@/assets/drops/plato-talavera/frente.webp";
import platoRepisa from "@/assets/drops/plato-talavera/repisa.webp";
import tapete from "@/assets/drops/tapete-grecas/frente.webp";
import volcan from "@/assets/drops/volcan/frente.webp";
import type { Palette } from "@/components/live/card-style";
import { AuctionSchema, type Auction } from "@/lib/grpc/gen/v1/auction_pb";
import type { CloseUp, Fact, Photo, Spec, Story } from "@/lib/mock/drops";

/**
 * Subastas cerradas simuladas. A diferencia de live.ts, el precio final sí va
 * en el HTML: ya no cambia.
 */

export interface ClosedBid {
  bidder: number;
  /** Apodo público; sin él se muestra "Postor 31". */
  nickname?: string;
  time: string;
  amount: number;
}

export interface ClosedLot {
  /** `description` es la línea de la tarjeta del catálogo. */
  auction: Auction;
  closedAt: Date;
  finalPrice: number;
  palette: Palette;
  photo: Photo;
  /** Palabras extra con las que se encuentra en el buscador. */
  keywords: string;
  specs: Spec[];
  /** De la más reciente a la primera; la primera ganó. */
  bids?: ClosedBid[];
  facts?: Fact[];
  story?: Story;
  closeUps?: { title: string; items: CloseUp[] };
}

/** Piezas por página en el catálogo. */
export const LOTS_PER_PAGE = 24;

/** "06" */
export function lotNumber({ auction }: { auction: Auction }): string {
  return String(auction.id).padStart(2, "0");
}

const nopal = { bidder: 118, nickname: "nopal_87" };

// Los meses de Date empiezan en 0: 10 es noviembre y 11, diciembre.
/** Del más reciente al más antiguo. */
export const closedLots: ClosedLot[] = [
  {
    auction: create(AuctionSchema, {
      id: 6,
      title: "Plato de talavera azul",
      subtitle: "Barro esmaltado, pieza única, condición nueva",
      description: "Barro esmaltado y pintado a mano. 32 cm de diámetro.",
      category: "Artesanías",
      condition: "Nueva",
    }),
    closedAt: new Date(2026, 11, 7, 21, 4),
    finalPrice: 2150,
    palette: "talavera",
    photo: {
      src: plato,
      alt: "Plato de talavera con flores azules y centro ocre",
    },
    keywords: "cerámica",
    specs: [
      { label: "Lote", value: "06" },
      { label: "Año", value: "2026" },
      { label: "Materiales", value: "Barro, esmalte y pigmentos minerales" },
      { label: "Medidas", value: "32 cm de diámetro, 4 cm de fondo" },
      { label: "Edición", value: "Pieza única" },
    ],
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
    facts: [
      {
        icon: "painted",
        title: "Pintado a mano",
        detail: "Sin calca ni plantilla",
      },
      {
        icon: "diameter",
        title: "32 cm de diámetro",
        detail: "4 cm de fondo",
      },
    ],
    story: {
      title: "Doce flores en el borde. Ninguna es igual.",
      body: "El dibujo se trazó a pincel sobre el esmalte crudo, donde no se puede borrar. De lejos parece simétrico; de cerca se nota en qué flor cargó más la mano.",
      photo: {
        src: platoRepisa,
        alt: "El plato sobre una repisa de madera, junto a unos libros y un jarrón blanco",
      },
    },
    closeUps: {
      title: "Míralo de cerca",
      items: [
        {
          title: "La flor del centro",
          body: "Ocho pétalos en dos azules alrededor de un botón ocre.",
          photo: {
            src: platoCentro,
            alt: "Acercamiento a la flor central de ocho pétalos",
          },
        },
        {
          title: "El borde",
          body: "Flores y hojas alternadas, con una línea azul que cierra la orilla.",
          photo: { src: platoBorde, alt: "Acercamiento a las flores del borde" },
        },
        {
          title: "El fondo",
          body: "Hundido, con una cadena de gotas que marca el cambio de nivel.",
          photo: {
            src: platoFondo,
            alt: "El plato visto de lado, con el fondo hundido",
          },
        },
      ],
    },
  },
  {
    auction: create(AuctionSchema, {
      id: 5,
      title: "Volcán al atardecer",
      description: "Óleo sobre lino con marco de madera. 120 × 90 cm.",
      category: "Pinturas",
    }),
    closedAt: new Date(2026, 10, 30),
    finalPrice: 9400,
    palette: "volcan",
    photo: {
      src: volcan,
      alt: "Pintura enmarcada de un volcán nevado al atardecer",
    },
    keywords: "cuadro",
    specs: [
      { label: "Lote", value: "05" },
      { label: "Técnica", value: "Óleo sobre lino" },
      { label: "Marco", value: "Madera" },
      { label: "Medidas", value: "120 × 90 cm" },
    ],
  },
  {
    auction: create(AuctionSchema, {
      id: 4,
      title: "Jarrón de barro negro",
      description: "Barro bruñido con una banda grabada de rombos.",
      category: "Artesanías",
    }),
    closedAt: new Date(2026, 10, 23),
    finalPrice: 3850,
    palette: "barro",
    photo: {
      src: jarron,
      alt: "Jarrón de barro negro con banda grabada de rombos",
    },
    keywords: "cerámica",
    specs: [
      { label: "Lote", value: "04" },
      { label: "Material", value: "Barro bruñido" },
      { label: "Decoración", value: "Banda grabada de rombos" },
    ],
  },
  {
    auction: create(AuctionSchema, {
      id: 3,
      title: "Tapete de lana con grecas",
      description: "Tejido en telar con lana teñida. 100 × 142 cm.",
      category: "Artesanías",
    }),
    closedAt: new Date(2026, 10, 16),
    finalPrice: 6700,
    palette: "tapete",
    photo: {
      src: tapete,
      alt: "Tapete rojo de lana con rombos y borde de grecas",
    },
    keywords: "textil",
    specs: [
      { label: "Lote", value: "03" },
      { label: "Material", value: "Lana teñida" },
      { label: "Técnica", value: "Tejido en telar" },
      { label: "Medidas", value: "100 × 142 cm" },
    ],
  },
  {
    auction: create(AuctionSchema, {
      id: 2,
      title: "Máscara de luchador",
      description: "Satín magenta con aplicaciones en plata y oro.",
      category: "Máscaras",
    }),
    closedAt: new Date(2026, 10, 9),
    finalPrice: 1900,
    palette: "luchador",
    photo: {
      src: luchador,
      alt: "Máscara de luchador magenta con ojos y boca en plata y oro",
    },
    keywords: "lucha libre",
    specs: [
      { label: "Lote", value: "02" },
      { label: "Material", value: "Satín magenta" },
      { label: "Decoración", value: "Aplicaciones en plata y oro" },
    ],
  },
  {
    auction: create(AuctionSchema, {
      id: 1,
      title: "Casco abierto para moto",
      description: "Franjas pintadas a mano sobre fondo turquesa.",
      category: "Motos",
    }),
    closedAt: new Date(2026, 10, 2),
    finalPrice: 2800,
    palette: "casco",
    photo: {
      src: casco,
      alt: "Casco abierto turquesa con franjas crema y naranja",
    },
    keywords: "",
    specs: [
      { label: "Lote", value: "01" },
      { label: "Decoración", value: "Franjas pintadas a mano" },
      { label: "Color", value: "Turquesa" },
    ],
  },
];
