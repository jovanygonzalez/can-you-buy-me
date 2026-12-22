import { CircleAlert, CircleCheck, CreditCard } from "lucide-react";

import { StatusStrip } from "@/components/live/status-strip";
import { Button } from "@/components/ui/button";

interface SavedCard {
  brand: string;
  last4: string;
  /** "08/29" */
  expires: string;
}

type PaymentMethodProps = {
  /** Abre el formulario de Stripe. */
  onAction: () => void;
} & ({ status: "none" | "declined" } | { status: "saved"; card: SavedCard });

/** Tarjeta guardada en /account. El número lo captura Stripe Elements. */
export function PaymentMethod(props: PaymentMethodProps) {
  const { status, onAction } = props;
  return (
    <section className="flex flex-col gap-4 rounded-cybm-card border border-cybm-border bg-cybm-surface p-6">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <CreditCard
          aria-hidden="true"
          className="size-7 shrink-0"
          strokeWidth={1.6}
        />
        <div className="min-w-0 flex-1 basis-40">
          <h3 className="text-lg leading-6 font-semibold">
            {props.status === "saved" ? (
              <>
                {props.card.brand} <span aria-hidden="true">•••• </span>
                <span className="sr-only">terminación </span>
                {props.card.last4}
              </>
            ) : (
              "Agrega una tarjeta para pujar"
            )}
          </h3>
          <p className="text-[15px] leading-[21px] text-cybm-muted">
            {props.status === "saved"
              ? `Vence ${props.card.expires}`
              : "Solo se cobra a tu tarjeta si ganas"}
          </p>
        </div>
        {status === "saved" && (
          <Button
            variant="outline"
            onClick={onAction}
            className="text-base font-semibold"
          >
            Cambiar
          </Button>
        )}
      </div>
      {status === "saved" && (
        <StatusStrip icon={CircleCheck} tone="success">
          Ya puedes pujar
        </StatusStrip>
      )}
      {status === "declined" && (
        <div role="alert">
          <StatusStrip icon={CircleAlert} tone="danger">
            Tu banco no aceptó la tarjeta. Prueba con otra.
          </StatusStrip>
        </div>
      )}
      {status !== "saved" && (
        <Button size="xl" onClick={onAction} className="w-full">
          {status === "declined" ? "Usar otra tarjeta" : "Agregar tarjeta"}
        </Button>
      )}
    </section>
  );
}
