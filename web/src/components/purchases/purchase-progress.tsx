import { Check } from "lucide-react";

import { formatShortDate, formatShortWeekday } from "@/lib/format";
import type { Purchase, PurchaseStage } from "@/lib/purchases";
import { cn } from "@/lib/utils";

import "./purchase-progress.css";

const LABELS = ["Ganada", "Pago", "En camino", "Entregada"];

/** Paso de LABELS en el que está cada etapa. */
const STEP: Record<PurchaseStage, number> = {
  "falta-direccion": 0,
  "pago-en-proceso": 1,
  "pago-rechazado": 1,
  "preparando-envio": 2,
  "en-camino": 2,
  entregada: 3,
};

interface PurchaseProgressProps {
  stage: PurchaseStage;
  dates: Purchase["dates"];
}

/** Los cuatro pasos de una compra, con el color de la pieza (--pieza-2). */
export function PurchaseProgress({ stage, dates }: PurchaseProgressProps) {
  // Ya pagada, la dirección es lo único que falta para enviarla.
  const waitsForAddress = stage === "falta-direccion" && dates.paid !== null;
  const current = waitsForAddress ? STEP["preparando-envio"] : STEP[stage];
  const delivered = stage === "entregada";
  const declined = stage === "pago-rechazado";

  const shortDate = (date: Date | null) => date && formatShortDate(date);
  const captions = [
    formatShortDate(dates.won),
    declined
      ? "Rechazado"
      : stage === "pago-en-proceso"
        ? "En proceso"
        : shortDate(dates.paid),
    stage === "preparando-envio"
      ? "Preparando"
      : waitsForAddress
        ? "Falta dirección"
        : shortDate(dates.shipped),
    delivered
      ? shortDate(dates.delivered)
      : dates.delivered && formatShortWeekday(dates.delivered),
  ];

  return (
    <ol aria-label="Avance de la compra" className="grid grid-cols-4">
      {LABELS.map((label, i) => {
        // "Ganada" siempre está cumplida: sin eso no hay compra.
        const done = i < current || i === 0 || delivered;
        const now = !done && i === current;
        // En camino ya se conoce la fecha estimada de entrega.
        const dated = i <= current || (i === 3 && stage === "en-camino");
        return (
          <li
            key={label}
            aria-current={now ? "step" : undefined}
            className="relative flex flex-col gap-2.5"
          >
            {i < LABELS.length - 1 && (
              <span
                aria-hidden="true"
                className={cn(
                  "absolute inset-x-0 top-[13px] h-0.5",
                  i < current ? "bg-(--pieza-2)" : "bg-cybm-border",
                )}
              />
            )}
            <span
              aria-hidden="true"
              className={cn(
                "relative flex size-7 items-center justify-center rounded-full border-2 bg-cybm-surface",
                done || now ? "border-(--pieza-2)" : "border-cybm-idle",
                done && "bg-(--pieza-2)",
                now && (declined ? "border-cybm-danger" : "purchase-step-now"),
              )}
            >
              {done && (
                <Check
                  className="size-4 text-cybm-primary-ink"
                  strokeWidth={3}
                />
              )}
              {now && (
                <span
                  className={cn(
                    "size-2.5 rounded-full",
                    declined ? "bg-cybm-danger" : "bg-(--pieza-2)",
                  )}
                />
              )}
            </span>
            <span className="pr-2 max-[900px]:pr-1">
              <span
                className={cn(
                  "block text-base leading-[22px] font-medium text-cybm-muted max-[900px]:text-sm max-[900px]:leading-5",
                  done && "font-semibold text-cybm-ink",
                  now && "font-bold text-cybm-ink",
                )}
              >
                {label}
                {done && <span className="sr-only">, completado</span>}
              </span>
              <span className="block min-h-5 text-sm leading-5 text-cybm-muted max-[900px]:text-[13px]">
                {dated && captions[i]}
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
