import { CircleCheck } from "lucide-react";
import { useId, useState } from "react";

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
import { Button } from "@/components/ui/button";
import { formatLongDate, formatPrice } from "@/lib/format";
import { markets } from "@/lib/market";
import type { Purchase } from "@/lib/purchases";

/** Una pieza que ya llegó: resumen en una fila, con el detalle plegado. */
export function DeliveredPurchase({ purchase }: { purchase: Purchase }) {
  const [open, setOpen] = useState(false);
  const detailId = useId();
  const { piece, dates } = purchase;
  const market = markets[purchase.country];

  return (
    <article
      data-paleta={purchasePalette(purchase)}
      className="flex flex-col gap-7 rounded-cybm-card border border-cybm-border bg-cybm-surface p-5 pr-7 shadow-cybm-card max-[900px]:p-4"
    >
      <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
        <PiecePhoto
          piece={piece}
          className="size-[120px] p-3 max-[640px]:size-20 max-[640px]:p-2"
        />
        <div className="min-w-0 flex-[1_1_180px]">
          <h3 className="text-xl leading-[27px] font-[650] tracking-[-0.01em]">
            {piece ? (
              <a href={piece.href} className="hover:text-cybm-muted">
                {piece.title}
              </a>
            ) : (
              purchaseTitle(purchase)
            )}
          </h3>
          <p className="leading-6 text-cybm-muted">
            Ganaste el lote {purchase.lot} por{" "}
            {formatPrice(purchase.amount, market)} {market.currency}
          </p>
          <p className="mt-1.5 flex items-center gap-2 leading-[23px] font-semibold text-cybm-success">
            <CircleCheck
              aria-hidden="true"
              className="size-5 shrink-0"
              strokeWidth={1.7}
            />
            {dates.delivered
              ? `Llegó el ${formatLongDate(dates.delivered)}`
              : "Ya llegó"}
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
        <PurchaseProgress stage="entregada" dates={dates} />
        <PurchaseDetails purchase={purchase} />
        <DeliveredActions purchase={purchase} />
      </div>
    </article>
  );
}
