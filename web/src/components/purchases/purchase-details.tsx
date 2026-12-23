import type { ReactNode } from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import { supportHref } from "@/lib/contact";
import { formatPrice } from "@/lib/format";
import type { Address, Purchase, PurchaseStage } from "@/lib/mock/purchases";
import { cn } from "@/lib/utils";

interface PurchaseDetailsProps {
  purchase: Purchase;
  address: Address;
  stage: PurchaseStage;
  /** Solo mientras la pieza no ha salido. */
  onChangeAddress?: () => void;
}

/** Envío, dirección y pago de una compra. */
export function PurchaseDetails({
  purchase,
  address,
  stage,
  onChangeAddress,
}: PurchaseDetailsProps) {
  const { amount, shippingCost, cardLast4, trackingNumber } = purchase;
  // Aún no hay guía ni cargo.
  const pending = stage !== "en-camino" && stage !== "entregada";
  return (
    <div className="flex flex-wrap gap-x-10 gap-y-7 border-t border-cybm-border pt-7">
      <Detail title="Envío">
        {stage === "pago-en-proceso" && <p>Estamos preparando tu pieza.</p>}
        {!pending && <p>Paquetería asegurada</p>}
        <p>
          {pending
            ? "Aquí verás tu número de guía."
            : `Guía ${trackingNumber}`}
        </p>
      </Detail>
      <Detail title="Dirección">
        <p>{address.recipient}</p>
        <p>{address.street}</p>
        <p>
          {address.neighborhood}, {address.postalCode}
        </p>
        <p>
          {address.city}, {address.state}
        </p>
        {onChangeAddress && (
          <Button
            variant="outline"
            onClick={onChangeAddress}
            className="mt-2.5 rounded-cybm text-base font-semibold text-cybm-ink"
          >
            Cambiar dirección
          </Button>
        )}
      </Detail>
      <Detail title="Pago">
        <dl>
          <PaymentRow label="Pieza" amount={amount} />
          <PaymentRow label="Envío asegurado" amount={shippingCost} />
          <PaymentRow
            label="Total"
            amount={amount + shippingCost}
            className="mt-1.5 border-t border-cybm-border pt-1.5 font-semibold text-cybm-ink"
          />
        </dl>
        {stage !== "pago-rechazado" && (
          <p className="mt-1.5">
            {pending
              ? `Se cobrará a tu tarjeta terminada en ${cardLast4}`
              : `Tarjeta terminada en ${cardLast4}`}
          </p>
        )}
        {!pending && (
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
  amount,
  className,
}: {
  label: string;
  amount: number;
  className?: string;
}) {
  return (
    <div className={cn("flex justify-between gap-4", className)}>
      <dt>{label}</dt>
      <dd>{formatPrice(amount)}</dd>
    </div>
  );
}

/** Lo que se puede hacer con una pieza que ya llegó. */
export function DeliveredActions() {
  return (
    <div className="flex flex-wrap gap-3">
      <a href="#" className={cn(buttonVariants({ size: "xl" }), "px-6")}>
        Ver certificado
      </a>
      <a
        href={supportHref("Problema con mi compra")}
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
