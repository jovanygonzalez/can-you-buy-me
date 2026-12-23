import type { ImageMetadata } from "astro";

import jarron from "@/content/pieces/04-jarron-barro/frente.webp";
import mascara from "@/content/pieces/07-mascara-maya/giro-04.webp";
import type { Palette } from "@/components/live/card-style";

/**
 * Compras simuladas de /account/compras. El .proto todavía no cubre compras,
 * envíos ni direcciones. Son datos privados: solo los importa la isla, nunca
 * el HTML estático.
 */

/** Etapas de una compra. También son los valores de `?etapa=`. */
export const PURCHASE_STAGES = [
  "falta-direccion",
  "pago-en-proceso",
  "pago-rechazado",
  "en-camino",
  "entregada",
] as const;

export type PurchaseStage = (typeof PURCHASE_STAGES)[number];

export const DEFAULT_STAGE: PurchaseStage = "en-camino";

export interface Address {
  recipient: string;
  phone: string;
  street: string;
  neighborhood: string;
  postalCode: string;
  city: string;
  state: string;
  /** Señas para quien entrega. */
  references?: string;
}

export interface Purchase {
  lot: string;
  title: string;
  /** Género gramatical de la pieza: "ganada" o "ganado". */
  gender: "f" | "m";
  /** Página del drop, si todavía existe. */
  href?: string;
  photo: { src: ImageMetadata; alt: string };
  palette: Palette;
  amount: number;
  shippingCost: number;
  cardLast4: string;
  trackingNumber: string;
  address: Address;
  /** `delivered` es la fecha estimada hasta que la pieza llega. */
  dates: { won: Date; paid: Date; shipped: Date; delivered: Date };
}

/** La dirección se copia en cada compra: cambiar la de la cuenta no la mueve. */
export const sampleAddress: Address = {
  recipient: "Nombre de ejemplo",
  phone: "5500000000",
  street: "Calle Durango 100, interior 4",
  neighborhood: "Roma Norte",
  postalCode: "06700",
  city: "Cuauhtémoc",
  state: "Ciudad de México",
};

// Los meses de Date empiezan en 0: 10 es noviembre y 11, diciembre.
export const activePurchase: Purchase = {
  lot: "07",
  title: "Máscara de estilo maya",
  gender: "f",
  href: "/drops/7",
  photo: { src: mascara, alt: "Máscara de estilo maya con mosaico verde" },
  palette: "mascara",
  amount: 12500,
  shippingCost: 480,
  cardLast4: "4242",
  trackingNumber: "7A30 1182 45",
  address: sampleAddress,
  dates: {
    won: new Date(2026, 11, 14),
    paid: new Date(2026, 11, 15),
    shipped: new Date(2026, 11, 19),
    delivered: new Date(2026, 11, 23),
  },
};

export const deliveredPurchases: Purchase[] = [
  {
    lot: "04",
    title: "Jarrón de barro negro",
    gender: "m",
    href: "/drops/4",
    photo: {
      src: jarron,
      alt: "Jarrón de barro negro con banda grabada de rombos",
    },
    palette: "barro",
    amount: 3850,
    shippingCost: 220,
    cardLast4: "4242",
    trackingNumber: "4C18 2207 31",
    address: sampleAddress,
    dates: {
      won: new Date(2026, 10, 23),
      paid: new Date(2026, 10, 24),
      shipped: new Date(2026, 10, 27),
      delivered: new Date(2026, 11, 2),
    },
  },
];
