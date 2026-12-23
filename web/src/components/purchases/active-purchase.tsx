import { useEffect, useRef } from "react";

import { AddressForm } from "@/components/purchases/address-form";
import {
  DeliveredActions,
  PurchaseDetails,
} from "@/components/purchases/purchase-details";
import { PurchaseProgress } from "@/components/purchases/purchase-progress";
import { buttonVariants } from "@/components/ui/button";
import { formatLongWeekday, formatPrice } from "@/lib/format";
import { defaultMarket } from "@/lib/market";
import type { Address, Purchase, PurchaseStage } from "@/lib/mock/purchases";
import { cn } from "@/lib/utils";

interface ActivePurchaseProps {
  purchase: Purchase;
  stage: PurchaseStage;
  address: Address;
  onSaveAddress: (address: Address) => void;
}

function statusFor(stage: PurchaseStage, delivered: Date) {
  switch (stage) {
    case "falta-direccion":
      return {
        title: "Falta tu dirección",
        detail: "La necesitamos para enviarte la pieza.",
      };
    case "pago-en-proceso":
      return {
        title: "Pago en proceso",
        detail: "Te avisaremos por correo en cuanto salga tu envío.",
      };
    case "en-camino":
      return {
        title: "En camino",
        detail: `Llega el ${formatLongWeekday(delivered)}`,
      };
    case "entregada":
      return {
        title: "Entregada",
        detail: `La recibiste el ${formatLongWeekday(delivered)}`,
      };
  }
}

/** La compra más reciente: en qué va y qué falta hacer. */
export function ActivePurchase({
  purchase,
  stage,
  address,
  onSaveAddress,
}: ActivePurchaseProps) {
  const { title, detail } = statusFor(stage, purchase.dates.delivered);
  const needsAddress = stage === "falta-direccion";

  // Al guardar, el formulario desaparece: el foco pasa al estado nuevo.
  const status = useRef<HTMLDivElement>(null);
  const previousStage = useRef(stage);
  useEffect(() => {
    if (previousStage.current !== stage) status.current?.focus();
    previousStage.current = stage;
  }, [stage]);

  return (
    <article
      data-paleta={purchase.palette}
      className="flex flex-col gap-7 rounded-cybm-card border border-cybm-border bg-cybm-surface p-7 shadow-cybm-card max-[900px]:p-4"
    >
      <div className="flex gap-8 max-[900px]:flex-col max-[900px]:gap-6">
        <div className="flex h-80 w-[300px] shrink-0 items-center justify-center rounded-2xl bg-cybm-mist p-5 max-[900px]:h-64 max-[900px]:w-full">
          <img
            src={purchase.photo.src.src}
            alt={purchase.photo.alt}
            className="max-h-full max-w-full object-contain"
          />
        </div>
        <div className="flex min-w-0 flex-1 flex-col justify-between gap-6">
          <div className="flex flex-wrap justify-between gap-x-6 gap-y-1 leading-[23px]">
            <a
              href={purchase.href}
              className="font-semibold hover:text-cybm-muted"
            >
              {purchase.title}
            </a>
            <span className="text-cybm-muted">
              Lote {purchase.lot}, ganad{purchase.gender === "f" ? "a" : "o"} por{" "}
              {formatPrice(purchase.amount)} {defaultMarket.currency}
            </span>
          </div>
          <div
            ref={status}
            tabIndex={-1}
            className="flex flex-col gap-1 outline-none"
          >
            <p className="text-4xl leading-[42px] font-bold tracking-[-0.03em]">
              {title}
            </p>
            <p className="text-[17px] leading-[25px] text-cybm-muted">
              {detail}
            </p>
          </div>
          <PurchaseProgress stage={stage} dates={purchase.dates} />
          {/* Reserva el alto del botón para que el card no salte de etapa a etapa. */}
          <div className="min-h-14 max-[900px]:min-h-0 max-[900px]:empty:hidden">
            {stage === "en-camino" && (
              <a
                href="#"
                className={cn(buttonVariants({ size: "xl" }), "px-6")}
              >
                Seguir mi envío
              </a>
            )}
            {stage === "entregada" && <DeliveredActions />}
          </div>
        </div>
      </div>
      {needsAddress ? (
        <AddressForm onSave={onSaveAddress} />
      ) : (
        <PurchaseDetails
          purchase={purchase}
          address={address}
          pending={stage === "pago-en-proceso"}
        />
      )}
    </article>
  );
}
