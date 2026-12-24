import type { Address } from "@/lib/address";
import { sampleAddress } from "@/lib/mock/purchases";

/**
 * Cuenta de ejemplo de /account, solo en desarrollo y con `?cuenta=`. La tarjeta
 * se usa siempre: la dará Stripe (PaymentService), que aún no está conectado.
 */

export interface SavedCard {
  brand: string;
  last4: string;
  /** "08 / 29" */
  expires: string;
}

export type CardState =
  | { status: "none" }
  /** El banco no la aceptó; no se guardó. */
  | { status: "declined" }
  /** El banco pide confirmar; todavía no se guarda. */
  | { status: "verify" }
  /** No se completó esa confirmación; no se guardó. */
  | { status: "verifyFailed" }
  /** El servicio de pagos no responde. */
  | { status: "unavailable" }
  | { status: "expired"; card: SavedCard }
  | { status: "saved"; card: SavedCard };

/** Valores de `?cuenta=`. */
export const ACCOUNT_VIEWS = [
  "lista",
  "nueva",
  "tarjeta-rechazada",
  "tarjeta-vencida",
  "tarjeta-por-confirmar",
  "tarjeta-sin-confirmar",
  "pagos-no-disponibles",
] as const;
export type AccountView = (typeof ACCOUNT_VIEWS)[number];

export const EMAIL = "correo@ejemplo.com";

/** Tarjeta de prueba de Stripe. */
export const sampleCard: SavedCard = {
  brand: "Visa",
  last4: "4242",
  expires: "08 / 29",
};

export function initialAccount(view: AccountView): {
  card: CardState;
  address: Address | null;
} {
  switch (view) {
    case "lista":
      return {
        card: { status: "saved", card: sampleCard },
        address: sampleAddress,
      };
    case "nueva":
      return { card: { status: "none" }, address: null };
    case "tarjeta-rechazada":
      return { card: { status: "declined" }, address: sampleAddress };
    case "tarjeta-vencida":
      return {
        card: {
          status: "expired",
          card: { ...sampleCard, expires: "08 / 26" },
        },
        address: sampleAddress,
      };
    case "tarjeta-por-confirmar":
      return { card: { status: "verify" }, address: sampleAddress };
    case "tarjeta-sin-confirmar":
      return { card: { status: "verifyFailed" }, address: sampleAddress };
    case "pagos-no-disponibles":
      return { card: { status: "unavailable" }, address: sampleAddress };
  }
}
