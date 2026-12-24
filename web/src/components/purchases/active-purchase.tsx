import { CircleAlert } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { StatusStrip } from "@/components/live/status-strip";
import { MarketProvider } from "@/components/market-context";
import { AddressForm } from "@/components/purchases/address-form";
import {
  PiecePhoto,
  purchasePalette,
  purchaseTitle,
} from "@/components/purchases/piece-photo";
import {
  DeliveredActions,
  PurchaseDetails,
} from "@/components/purchases/purchase-details";
import { PurchaseProgress } from "@/components/purchases/purchase-progress";
import { purchaseStatus } from "@/components/purchases/purchase-status";
import { buttonVariants } from "@/components/ui/button";
import type { Address } from "@/lib/address";
import { supportHref } from "@/lib/contact";
import { formatPrice } from "@/lib/format";
import { markets } from "@/lib/market";
import type { Purchase } from "@/lib/purchases";
import { cn } from "@/lib/utils";

interface ActivePurchaseProps {
  purchase: Purchase;
  onSaveAddress: (address: Address) => void | Promise<void>;
}

/** Una compra en curso: en qué va y qué falta hacer. */
export function ActivePurchase({
  purchase,
  onSaveAddress,
}: ActivePurchaseProps) {
  const { piece, stage, address, trackingUrl } = purchase;
  const market = markets[purchase.country];
  const { title, detail } = purchaseStatus(purchase);
  const needsAddress = stage === "falta-direccion";
  const [changingAddress, setChangingAddress] = useState(false);
  // Se puede corregir mientras la pieza no haya salido.
  const canChangeAddress = stage !== "en-camino" && stage !== "entregada";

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
      data-paleta={purchasePalette(purchase)}
      className="flex flex-col gap-7 rounded-cybm-card border border-cybm-border bg-cybm-surface p-7 shadow-cybm-card max-[900px]:p-4"
    >
      <div className="flex gap-8 max-[900px]:flex-col max-[900px]:gap-6">
        <PiecePhoto
          piece={piece}
          className="h-80 w-[300px] p-5 max-[900px]:h-64 max-[900px]:w-full"
        />
        <div className="flex min-w-0 flex-1 flex-col justify-between gap-6">
          <div className="flex flex-wrap justify-between gap-x-6 gap-y-1 leading-[23px]">
            {piece ? (
              <a
                href={piece.href}
                className="font-semibold hover:text-cybm-muted"
              >
                {piece.title}
              </a>
            ) : (
              <span className="font-semibold">{purchaseTitle(purchase)}</span>
            )}
            <span className="text-cybm-muted">
              Ganaste el lote {purchase.lot} por{" "}
              {formatPrice(purchase.amount, market)} {market.currency}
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
            {stage === "en-camino" && trackingUrl && (
              <a
                href={trackingUrl}
                className={cn(buttonVariants({ size: "xl" }), "px-6")}
              >
                Seguir mi envío
              </a>
            )}
            {stage === "entregada" && <DeliveredActions purchase={purchase} />}
          </div>
        </div>
      </div>
      {stage === "pago-rechazado" && <DeclinedCharge purchase={purchase} />}
      {editing && (
        // Los campos son los del país de la subasta, no los de la página.
        <MarketProvider country={purchase.country}>
          {needsAddress ? (
            <AddressForm onSave={onSaveAddress} />
          ) : (
            <AddressForm
              initial={address ?? undefined}
              note={
                address
                  ? "Solo cambia esta compra. La dirección de tu cuenta se queda igual."
                  : undefined
              }
              onSave={async (next) => {
                await onSaveAddress(next);
                setChangingAddress(false);
              }}
              onCancel={() => setChangingAddress(false)}
            />
          )}
        </MarketProvider>
      )}
      {!editing && (
        <PurchaseDetails
          purchase={purchase}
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
  const { amount, shippingCost, cardLast4, paymentUrl, lot } = purchase;
  const total = formatPrice(
    amount + (shippingCost ?? 0),
    markets[purchase.country],
  );
  return (
    <div className="flex flex-col gap-4">
      <StatusStrip icon={CircleAlert} tone="danger">
        Tu banco no aceptó el cargo de {total} a tu tarjeta
        {cardLast4 && ` terminada en ${cardLast4}`}
      </StatusStrip>
      <div className="flex flex-wrap gap-3 max-[640px]:*:flex-auto">
        {/* El enlace lo crea el administrador en Stripe; falta en el backend. */}
        {paymentUrl && (
          <a
            href={paymentUrl}
            className={cn(buttonVariants({ size: "xl" }), "px-6")}
          >
            Pagar {total}
          </a>
        )}
        <a
          href={supportHref(`Pago del lote ${lot}`)}
          className={cn(
            buttonVariants({ size: "xl", variant: "outline" }),
            "border-cybm-ink px-6",
          )}
        >
          Pedir ayuda
        </a>
      </div>
      {paymentUrl && (
        <p className="text-[15px] leading-[21px] text-pretty text-cybm-muted">
          Se abre la página segura de Stripe. Ahí puedes usar otra tarjeta o
          autorizar el pago con tu banco.
        </p>
      )}
    </div>
  );
}
