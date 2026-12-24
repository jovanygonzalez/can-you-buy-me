import { useState } from "react";

import { useMarket } from "@/components/market-context";
import { Button, buttonVariants } from "@/components/ui/button";
import type { AuctionProblem } from "@/lib/auction-feed";
import { marketPath } from "@/lib/market";
import { cn } from "@/lib/utils";

interface BidUnavailableProps {
  problem: AuctionProblem;
  onRetry: () => Promise<void>;
  /** Vitrina ocupa la esquina superior derecha. */
  cornerTaken: boolean;
}

/** Contenido del card de puja cuando no hay precio que mostrar. */
export function BidUnavailable({
  problem,
  onRetry,
  cornerTaken,
}: BidUnavailableProps) {
  const { country, t } = useMarket();
  const [retrying, setRetrying] = useState(false);
  const missing = problem === "missing";
  const { label, title, body } = missing
    ? t.noPrice.missing
    : { ...t.noPrice.unread, body: t.noPrice.unread[problem] };

  async function retry() {
    setRetrying(true);
    await onRetry();
    setRetrying(false);
  }

  return (
    <div className="relative flex min-h-[340px] flex-col gap-5 p-6 max-[900px]:min-h-0 max-[900px]:gap-3.5 max-[900px]:px-4 max-[900px]:pt-[18px] max-[900px]:pb-5">
      <p className="flex items-center gap-2 text-[15px] leading-[21px] font-semibold text-cybm-muted">
        <span
          aria-hidden="true"
          className="size-[9px] rounded-full bg-cybm-idle"
        />
        {label}
      </p>

      {!missing && (
        <div aria-hidden="true" className="flex flex-col gap-2.5">
          <div className="h-14 w-[62%] rounded-cybm bg-cybm-mist max-[900px]:h-10" />
          <div className="h-[18px] w-2/5 rounded-cybm bg-cybm-mist max-[900px]:hidden" />
        </div>
      )}

      <div
        role={missing ? "alert" : "status"}
        className={cn(
          "flex flex-col gap-1.5",
          cornerTaken && (missing ? "pr-28" : "max-[900px]:pr-28"),
        )}
      >
        <h2 className="text-[22px] leading-tight font-[650] tracking-[-0.02em] text-balance max-[900px]:text-[19px]">
          {title}
        </h2>
        <p className="leading-[25px] text-pretty text-cybm-muted">{body}</p>
      </div>

      {missing ? (
        <a
          href={marketPath(country, "/drops")}
          className={cn(
            buttonVariants({ size: "xl" }),
            "mt-auto w-full bg-(--bid-cta) hover:bg-(--bid-cta)/85",
          )}
        >
          {t.noPrice.missing.action}
        </a>
      ) : (
        <Button
          size="xl"
          variant="outline"
          aria-disabled={retrying}
          onClick={retrying ? undefined : () => void retry()}
          className="mt-auto w-full aria-disabled:cursor-default aria-disabled:border-cybm-border aria-disabled:bg-cybm-mist aria-disabled:text-cybm-muted"
        >
          {retrying ? t.failure.retrying : t.noPrice.unread.action}
        </Button>
      )}
    </div>
  );
}
