import { CircleCheck } from "lucide-react";
import { useId, useState } from "react";

import {
  DeliveredActions,
  PurchaseDetails,
} from "@/components/purchases/purchase-details";
import { PurchaseProgress } from "@/components/purchases/purchase-progress";
import { Button } from "@/components/ui/button";
import { formatLongDate, formatPrice } from "@/lib/format";
import { defaultMarket } from "@/lib/market";
import type { Purchase } from "@/lib/mock/purchases";

/** Una pieza que ya llegó: resumen en una fila, con el detalle plegado. */
export function DeliveredPurchase({ purchase }: { purchase: Purchase }) {
  const [open, setOpen] = useState(false);
  const detailId = useId();
  const ending = purchase.gender === "f" ? "a" : "o";

  return (
    <article
      data-paleta={purchase.palette}
      className="flex flex-col gap-7 rounded-cybm-card border border-cybm-border bg-cybm-surface p-5 pr-7 shadow-cybm-card max-[900px]:p-4"
    >
      <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
        <div className="flex size-[120px] shrink-0 items-center justify-center rounded-2xl bg-cybm-mist p-3 max-[640px]:size-20 max-[640px]:p-2">
          <img
            src={purchase.photo.src.src}
            alt={purchase.photo.alt}
            className="max-h-full max-w-full object-contain"
          />
        </div>
        <div className="min-w-0 flex-[1_1_180px]">
          <h3 className="text-xl leading-[27px] font-[650] tracking-[-0.01em]">
            {purchase.href ? (
              <a href={purchase.href} className="hover:text-cybm-muted">
                {purchase.title}
              </a>
            ) : (
              purchase.title
            )}
          </h3>
          <p className="leading-6 text-cybm-muted">
            Lote {purchase.lot}, ganad{ending} por{" "}
            {formatPrice(purchase.amount)} {defaultMarket.currency}
          </p>
          <p className="mt-1.5 flex items-center gap-2 leading-[23px] font-semibold text-cybm-success">
            <CircleCheck
              aria-hidden="true"
              className="size-5 shrink-0"
              strokeWidth={1.7}
            />
            Entregad{ending} el {formatLongDate(purchase.dates.delivered)}
          </p>
        </div>
        <Button
          size="xl"
          variant="outline"
          aria-expanded={open}
          aria-controls={detailId}
          onClick={() => setOpen(!open)}
          className="border-cybm-ink px-6 aria-expanded:bg-background max-[640px]:w-full"
        >
          {open ? "Ocultar detalle" : "Ver detalle"}
        </Button>
      </div>
      <div
        id={detailId}
        hidden={!open}
        className="flex flex-col gap-7 pb-2 pl-2 max-[900px]:p-0 [&[hidden]]:hidden"
      >
        <PurchaseProgress stage="entregada" dates={purchase.dates} />
        <PurchaseDetails
          purchase={purchase}
          address={purchase.address}
          stage="entregada"
        />
        <DeliveredActions />
      </div>
    </article>
  );
}
