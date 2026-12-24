/**
 * Lo que ganó la persona: lo guarda PurchaseService. Son datos privados: solo
 * los piden las islas, nunca el HTML estático.
 */
import { useCallback, useEffect, useState } from "react";

import type { Palette } from "@/components/live/card-style";
import { fromMessage, toMessage, type Address } from "@/lib/address";
import { isMockSession } from "@/lib/alias";
import { purchaseClient } from "@/lib/grpc";
import { logError, toAppError, type FailureKind } from "@/lib/grpc/errors";
import {
  PurchaseStage as Stage,
  type Purchase as PurchaseMessage,
} from "@/lib/grpc/gen/v1/purchase_pb";
import { defaultCountry, markets, type Country } from "@/lib/market";
import { useUserId } from "@/lib/use-session";

/** Etapas de una compra. En desarrollo también son los valores de `?etapa=`. */
export const PURCHASE_STAGES = [
  "falta-direccion",
  "pago-en-proceso",
  "pago-rechazado",
  "preparando-envio",
  "en-camino",
  "entregada",
] as const;

export type PurchaseStage = (typeof PURCHASE_STAGES)[number];

/** Texto y foto de una pieza. Se preparan en el build (purchase-pieces.ts). */
export interface PurchasePiece {
  title: string;
  href: string;
  photo: { src: string; alt: string };
  palette: Palette;
}

/** Por id de subasta. */
export type PurchasePieces = Record<number, PurchasePiece>;

export interface Purchase {
  auctionId: number;
  /** "07" */
  lot: string;
  country: Country;
  /** null si la página de la pieza no está publicada. */
  piece: PurchasePiece | null;
  stage: PurchaseStage;
  amount: number;
  /** null = por confirmar. */
  shippingCost: number | null;
  trackingNumber: string | null;
  /** null = falta. */
  address: Address | null;
  dates: {
    won: Date;
    paid: Date | null;
    shipped: Date | null;
    /** Estimada hasta que la pieza llega; null si todavía no se sabe. */
    delivered: Date | null;
  };
  // El backend todavía no da nada de esto; sin el dato no se muestra.
  cardLast4?: string;
  trackingUrl?: string;
  paymentUrl?: string;
  certificateUrl?: string;
}

const STAGES: Record<Stage, PurchaseStage> = {
  [Stage.UNSPECIFIED]: "pago-en-proceso",
  [Stage.NEEDS_ADDRESS]: "falta-direccion",
  [Stage.PAYMENT_PENDING]: "pago-en-proceso",
  [Stage.PAYMENT_DECLINED]: "pago-rechazado",
  [Stage.PREPARING]: "preparando-envio",
  [Stage.SHIPPED]: "en-camino",
  [Stage.DELIVERED]: "entregada",
};

const toDate = (ms: bigint) => (ms ? new Date(Number(ms)) : null);

const toCountry = (code: string): Country =>
  code in markets ? (code as Country) : defaultCountry;

export function toPurchase(
  message: PurchaseMessage,
  pieces: PurchasePieces,
): Purchase {
  const { auctionId, address } = message;
  return {
    auctionId,
    lot: String(auctionId).padStart(2, "0"),
    country: toCountry(message.countryCode),
    piece: pieces[auctionId] ?? null,
    stage: STAGES[message.stage] ?? "pago-en-proceso",
    amount: message.amount,
    shippingCost: message.shippingCost ?? null,
    trackingNumber: message.trackingNumber || null,
    address: address ? fromMessage(address) : null,
    dates: {
      won: new Date(Number(message.wonAtUnixMs)),
      paid: toDate(message.paidAtUnixMs),
      shipped: toDate(message.shippedAtUnixMs),
      delivered:
        toDate(message.deliveredAtUnixMs) ??
        toDate(message.estimatedDeliveryAtUnixMs),
    },
  };
}

export interface MyPurchases {
  /** De la más reciente a la más antigua; null mientras no se han leído. */
  purchases: Purchase[] | null;
  /** Por qué no se pudieron leer. */
  failure: FailureKind | null;
  retry: () => void;
  /** Cambia a dónde se envía una compra. Falla si no se pudo guardar. */
  saveAddress: (purchase: Purchase, address: Address) => Promise<void>;
}

/** Compras de quien tiene la sesión. `pieces` no debe cambiar entre renders. */
export function usePurchases(pieces: PurchasePieces): MyPurchases {
  const userId = useUserId();
  const [purchases, setPurchases] = useState<Purchase[] | null>(null);
  const [failure, setFailure] = useState<FailureKind | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    // Lo de una cuenta no debe verse en la siguiente.
    setPurchases(isMockSession() ? [] : null);
    setFailure(null);
    if (userId === null) return;
    let current = true;
    purchaseClient.listMyPurchases({}).then(
      (response) => {
        if (!current) return;
        setPurchases(response.purchases.map((it) => toPurchase(it, pieces)));
      },
      (error: unknown) => {
        logError("ListMyPurchases", error);
        if (current) setFailure(toAppError(error).kind);
      },
    );
    return () => {
      current = false;
    };
  }, [userId, attempt, pieces]);

  const retry = useCallback(() => setAttempt((count) => count + 1), []);

  const saveAddress = useCallback(
    async ({ auctionId, country }: Purchase, address: Address) => {
      const saved = toPurchase(
        await purchaseClient.setPurchaseAddress({
          auctionId,
          address: toMessage(country, address),
        }),
        pieces,
      );
      setPurchases(
        (list) =>
          list?.map((it) => (it.auctionId === auctionId ? saved : it)) ?? null,
      );
    },
    [pieces],
  );

  return { purchases, failure, retry, saveAddress };
}
