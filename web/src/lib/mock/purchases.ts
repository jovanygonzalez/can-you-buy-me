import jarron from "@/content/pieces/04-jarron-barro/frente.webp";
import mascara from "@/content/pieces/07-mascara-maya/giro-04.webp";
import type { Address } from "@/lib/address";
import type { Purchase, PurchaseStage } from "@/lib/purchases";

/**
 * Compras de ejemplo de /account y /account/compras, solo en desarrollo y solo
 * con `?etapa=`: sirven para ver cada etapa, incluso lo que el backend aún no da.
 */

export const DEFAULT_STAGE: PurchaseStage = "en-camino";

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
const activePurchase: Purchase = {
  auctionId: 7,
  lot: "07",
  country: "MX",
  piece: {
    title: "Máscara de estilo maya",
    href: "/drops/7",
    photo: {
      src: mascara.src,
      alt: "Máscara de estilo maya con mosaico verde",
    },
    palette: "mascara",
  },
  stage: DEFAULT_STAGE,
  amount: 12500,
  shippingCost: 480,
  trackingNumber: "7A30 1182 45",
  address: sampleAddress,
  dates: {
    won: new Date(2026, 11, 14),
    paid: new Date(2026, 11, 15),
    shipped: new Date(2026, 11, 19),
    delivered: new Date(2026, 11, 23),
  },
  cardLast4: "4242",
  trackingUrl: "#",
  paymentUrl: "#",
  certificateUrl: "#",
};

/** La compra de ejemplo en una etapa, sin los datos que ahí aún no existen. */
export function samplePurchase(stage: PurchaseStage): Purchase {
  const { dates, trackingNumber } = activePurchase;
  const sent = stage === "en-camino" || stage === "entregada";
  const paid = sent || stage === "preparando-envio";
  return {
    ...activePurchase,
    stage,
    address: stage === "falta-direccion" ? null : sampleAddress,
    trackingNumber: sent ? trackingNumber : null,
    dates: {
      won: dates.won,
      paid: paid ? dates.paid : null,
      shipped: sent ? dates.shipped : null,
      delivered: sent ? dates.delivered : null,
    },
  };
}

export const deliveredPurchases: Purchase[] = [
  {
    auctionId: 4,
    lot: "04",
    country: "MX",
    piece: {
      title: "Jarrón de barro negro",
      href: "/drops/4",
      photo: {
        src: jarron.src,
        alt: "Jarrón de barro negro con banda grabada de rombos",
      },
      palette: "barro",
    },
    stage: "entregada",
    amount: 3850,
    shippingCost: 220,
    trackingNumber: "4C18 2207 31",
    address: sampleAddress,
    dates: {
      won: new Date(2026, 10, 23),
      paid: new Date(2026, 10, 24),
      shipped: new Date(2026, 10, 27),
      delivered: new Date(2026, 11, 2),
    },
    cardLast4: "4242",
    certificateUrl: "#",
  },
];
