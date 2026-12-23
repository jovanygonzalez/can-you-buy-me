import type { ReactNode } from "react";

import { buttonVariants } from "@/components/ui/button";
import { formatPrice } from "@/lib/format";
import type { Address, Purchase } from "@/lib/mock/purchases";
import { cn } from "@/lib/utils";

interface PurchaseDetailsProps {
  purchase: Purchase;
  address: Address;
  /** El pago sigue en proceso: aún no hay guía ni cargo. */
  pending?: boolean;
}

/** Envío, dirección y pago de una compra. */
export function PurchaseDetails({
  purchase,
  address,
  pending = false,
}: PurchaseDetailsProps) {
  const { amount, shippingCost, cardLast4, trackingNumber } = purchase;
  return (
    <div className="flex flex-wrap gap-x-10 gap-y-7 border-t border-cybm-border pt-7">
      <Detail title="Envío">
        <p>{pending ? "Estamos preparando tu pieza." : "Paquetería asegurada"}</p>
        <p>
          {pending
            ? "Aquí verás tu número de guía."
            : `Guía ${trackingNumber}`}
        </p>
      </Detail>
      <Detail title="Dirección">
        <p>{address.street}</p>
        <p>
          {address.neighborhood}, {address.postalCode}
        </p>
        <p>{address.city}</p>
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
        <p className="mt-1.5">
          {pending
            ? `Se cobrará a tu tarjeta terminada en ${cardLast4}`
            : `Tarjeta terminada en ${cardLast4}`}
        </p>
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
        href="mailto:hola@canyoubuyme.com"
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
