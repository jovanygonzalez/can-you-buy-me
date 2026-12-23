import { CircleAlert } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { StatusStrip } from "@/components/live/status-strip";
import { AddressForm } from "@/components/purchases/address-form";
import {
  DeliveredActions,
  PurchaseDetails,
} from "@/components/purchases/purchase-details";
import { PurchaseProgress } from "@/components/purchases/purchase-progress";
import { purchaseStatus } from "@/components/purchases/purchase-status";
import { buttonVariants } from "@/components/ui/button";
import { supportHref } from "@/lib/contact";
import { formatPrice } from "@/lib/format";
import { defaultMarket } from "@/lib/market";
import type { Address, Purchase, PurchaseStage } from "@/lib/mock/purchases";
import { cn } from "@/lib/utils";

interface ActivePurchaseProps {
  purchase: Purchase;
  stage: PurchaseStage;
  address: Address;
  onSaveAddress: (address: Address) => void;
}

/** La compra más reciente: en qué va y qué falta hacer. */
export function ActivePurchase({
  purchase,
  stage,
  address,
  onSaveAddress,
}: ActivePurchaseProps) {
  const { title, detail } = purchaseStatus(stage, purchase.dates.delivered);
  const needsAddress = stage === "falta-direccion";
  const [changingAddress, setChangingAddress] = useState(false);
  // Se puede corregir mientras la pieza no haya salido.
  const canChangeAddress =
    stage === "pago-en-proceso" || stage === "pago-rechazado";

  // Al guardar o cancelar, el formulario desaparece: el foco pasa al estado.
  const status = useRef<HTMLDivElement>(null);
  const editing = needsAddress || changingAddress;
  const wasEditing = useRef(editing);
  useEffect(() => {
    if (wasEditing.current && !editing) status.current?.focus();
    wasEditing.current = editing;
  }, [editing]);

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
      {stage === "pago-rechazado" && <DeclinedCharge purchase={purchase} />}
      {needsAddress && <AddressForm onSave={onSaveAddress} />}
      {changingAddress && (
        <AddressForm
          initial={address}
          note="Solo cambia esta compra. La dirección de tu cuenta se queda igual."
          onSave={(next) => {
            onSaveAddress(next);
            setChangingAddress(false);
          }}
          onCancel={() => setChangingAddress(false)}
        />
      )}
      {!editing && (
        <PurchaseDetails
          purchase={purchase}
          address={address}
          stage={stage}
          onChangeAddress={
            canChangeAddress ? () => setChangingAddress(true) : undefined
          }
        />
      )}
    </article>
  );
}

/** El banco rechazó el cobro: se paga en la página de Stripe (Payment Link). */
function DeclinedCharge({ purchase }: { purchase: Purchase }) {
  const total = formatPrice(purchase.amount + purchase.shippingCost);
  return (
    <div className="flex flex-col gap-4">
      <StatusStrip icon={CircleAlert} tone="danger">
        Tu banco no aceptó el cargo de {total} a tu tarjeta terminada en{" "}
        {purchase.cardLast4}
      </StatusStrip>
      <div className="flex flex-wrap gap-3 max-[640px]:*:flex-auto">
        {/* El enlace lo crea el administrador en Stripe; falta en el backend. */}
        <a href="#" className={cn(buttonVariants({ size: "xl" }), "px-6")}>
          Pagar {total}
        </a>
        <a
          href={supportHref(`Pago del lote ${purchase.lot}`)}
          className={cn(
            buttonVariants({ size: "xl", variant: "outline" }),
            "border-cybm-ink px-6",
          )}
        >
          Pedir ayuda
        </a>
      </div>
      <p className="text-[15px] leading-[21px] text-pretty text-cybm-muted">
        Se abre la página segura de Stripe. Ahí puedes usar otra tarjeta o
        autorizar el pago con tu banco.
      </p>
    </div>
  );
}
