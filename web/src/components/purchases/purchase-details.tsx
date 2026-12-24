import type { ReactNode } from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import { supportHref } from "@/lib/contact";
import { formatLongDate, formatPrice } from "@/lib/format";
import { markets } from "@/lib/market";
import type { Purchase } from "@/lib/purchases";
import { cn } from "@/lib/utils";

interface PurchaseDetailsProps {
  purchase: Purchase;
  /** Solo mientras la pieza no ha salido. */
  onChangeAddress?: () => void;
}

/** Envío, dirección y pago de una compra. */
export function PurchaseDetails({
  purchase,
  onChangeAddress,
}: PurchaseDetailsProps) {
  const { stage, address, amount, shippingCost, cardLast4 } = purchase;
  const { paid } = purchase.dates;
  const market = markets[purchase.country];
  const sent = stage === "en-camino" || stage === "entregada";
  const card = cardLast4 ? `tarjeta terminada en ${cardLast4}` : null;
  return (
    <div className="flex flex-wrap gap-x-10 gap-y-7 border-t border-cybm-border pt-7">
      <Detail title="Envío">
        {stage === "preparando-envio" && <p>Estamos preparando tu pieza.</p>}
        {sent && <p>Paquetería asegurada</p>}
        <p>
          {purchase.trackingNumber
            ? `Guía ${purchase.trackingNumber}`
            : sent
              ? "Número de guía por confirmar"
              : "Aquí verás tu número de guía."}
        </p>
      </Detail>
      <Detail title="Dirección">
        {address ? (
          <>
            <p>{address.recipient}</p>
            <p>{address.street}</p>
            <p>
              {address.neighborhood}, {address.postalCode}
            </p>
            <p>
              {address.city}, {address.state}
            </p>
          </>
        ) : (
          <p>Todavía no la tenemos.</p>
        )}
        {onChangeAddress && (
          <Button
            variant="outline"
            onClick={onChangeAddress}
            className="mt-2.5 rounded-cybm text-base font-semibold text-cybm-ink"
          >
            {address ? "Cambiar dirección" : "Agregar dirección"}
          </Button>
        )}
      </Detail>
      <Detail title="Pago">
        <dl>
          <PaymentRow label="Pieza">{formatPrice(amount, market)}</PaymentRow>
          <PaymentRow label="Envío asegurado">
            {shippingCost === null
              ? "Por confirmar"
              : formatPrice(shippingCost, market)}
          </PaymentRow>
          {shippingCost !== null && (
            <PaymentRow
              label="Total"
              className="mt-1.5 border-t border-cybm-border pt-1.5 font-semibold text-cybm-ink"
            >
              {formatPrice(amount + shippingCost, market)}
            </PaymentRow>
          )}
        </dl>
        {stage !== "pago-rechazado" && (
          <p className="mt-1.5">
            {paid
              ? `Pago recibido el ${formatLongDate(paid)}${card ? `, ${card}` : ""}`
              : `Se cobrará a tu ${card ?? "tarjeta"}`}
          </p>
        )}
        {paid && (
          <a
            href={supportHref(`Factura del lote ${purchase.lot}`)}
            className="inline-flex h-11 items-center font-semibold text-cybm-ink underline underline-offset-4 hover:text-cybm-muted"
          >
            Pedir factura
          </a>
        )}
      </Detail>
    </div>
  );
}

function Detail({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="min-w-0 flex-[1_1_240px]">
      <h3 className="mb-2 leading-[22px] font-[650]">{title}</h3>
      <div className="leading-[25px] wrap-anywhere text-cybm-muted">
        {children}
      </div>
    </div>
  );
}

function PaymentRow({
  label,
  children,
  className,
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex justify-between gap-4", className)}>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

/** Lo que se puede hacer con una pieza que ya llegó. */
export function DeliveredActions({ purchase }: { purchase: Purchase }) {
  const { certificateUrl, lot } = purchase;
  return (
    <div className="flex flex-wrap gap-3">
      {certificateUrl && (
        <a
          href={certificateUrl}
          className={cn(buttonVariants({ size: "xl" }), "px-6")}
        >
          Ver certificado
        </a>
      )}
      <a
        href={supportHref(`Problema con el lote ${lot}`)}
        className={cn(
          buttonVariants({ size: "xl", variant: "outline" }),
          "border-cybm-ink px-6",
        )}
      >
        Reportar un problema
      </a>
    </div>
  );
}
