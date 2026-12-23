import { purchaseStatus } from "@/components/purchases/purchase-status";
import { buttonVariants } from "@/components/ui/button";
import type { Purchase, PurchaseStage } from "@/lib/mock/purchases";
import { cn } from "@/lib/utils";

const PURCHASES = "/account/compras";

/** Resumen de la compra en curso; el detalle está en Mis compras. */
export function CurrentPurchase({
  purchase,
  stage,
}: {
  purchase: Purchase;
  stage: PurchaseStage;
}) {
  const { title, detail } = purchaseStatus(stage, purchase.dates.delivered);
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-x-6">
        <h2 className="text-[22px] leading-7 font-[650] tracking-[-0.02em]">
          Tu compra en curso
        </h2>
        <a
          href={PURCHASES}
          className="flex h-11 items-center font-semibold underline underline-offset-4 hover:text-cybm-muted"
        >
          Ver todas mis compras
        </a>
      </div>
      <article className="flex flex-wrap items-center gap-x-5 gap-y-4 rounded-cybm-card border border-cybm-border bg-cybm-surface p-5 shadow-cybm-card">
        <div className="flex size-[120px] shrink-0 items-center justify-center rounded-2xl bg-cybm-mist p-3 max-[640px]:size-24">
          <img
            src={purchase.photo.src.src}
            alt={purchase.photo.alt}
            className="max-h-full max-w-full object-contain"
          />
        </div>
        <div className="flex min-w-0 flex-[1_1_160px] flex-col gap-1">
          <p className="text-[29px] leading-[33px] font-bold tracking-[-0.02em]">
            {title}
          </p>
          <p>{detail}</p>
          <p className="text-cybm-muted">
            {purchase.title}, lote {purchase.lot}
          </p>
        </div>
        <a
          // Simulado: la etapa viaja en la URL.
          href={`${PURCHASES}?etapa=${stage}`}
          className={cn(
            buttonVariants({ size: "xl", variant: "outline" }),
            "border-cybm-ink px-6 max-[640px]:w-full",
          )}
        >
          Ver mi compra
        </a>
      </article>
    </section>
  );
}
