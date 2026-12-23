import { AuctionStatus } from "@/components/catalog/auction-status";
import { Countdown } from "@/components/countdown";
import type { Palette } from "@/components/live/card-style";
import { buttonVariants } from "@/components/ui/button";
import { formatPrice } from "@/lib/format";
import { defaultMarket } from "@/lib/market";
import { useCurrentAuction } from "@/lib/mock/current-auction";
import { cn } from "@/lib/utils";

import "../piece-border.css";

interface CurrentAuctionProps {
  href: string;
  title: string;
  summary: string;
  photo: { src: string; alt: string };
  palette: Palette;
}

/** La subasta en curso o la siguiente, en grande al inicio del catálogo. */
export default function CurrentAuction({
  href,
  title,
  summary,
  photo,
  palette,
}: CurrentAuctionProps) {
  const auction = useCurrentAuction();

  if (auction.status === "none" || auction.status === "closed") {
    return (
      <section className="flex flex-col gap-1 border-y border-cybm-border py-7">
        <h2 className="text-lg leading-6 font-semibold">
          Por ahora no hay subasta abierta
        </h2>
        <p className="leading-[25px] text-cybm-muted">
          La próxima pieza se anuncia en esta página.
        </p>
      </section>
    );
  }

  const live = auction.status === "live";
  return (
    <section
      aria-label={live ? "En vivo" : "Próxima"}
      data-paleta={palette}
      className="flex flex-wrap items-center gap-x-12 gap-y-7"
    >
      <div
        className={cn(
          "flex h-[clamp(300px,32vw,400px)] min-w-0 flex-[1_1_min(560px,100%)] items-center justify-center rounded-cybm-media p-6",
          live
            ? "piece-border"
            : "border-4 border-transparent bg-cybm-mist",
        )}
      >
        <img
          src={photo.src}
          alt={photo.alt}
          className="size-full object-contain"
        />
      </div>
      <div className="flex min-w-0 flex-[1_1_min(340px,100%)] flex-col gap-6">
        <div className="flex flex-col gap-2">
          <div className="leading-[22px]">
            <AuctionStatus auction={auction} />
          </div>
          <h2 className="text-[29px] leading-[1.15] font-[650] tracking-[-0.02em] text-balance">
            {title}
          </h2>
          <p className="text-[17px] leading-6 text-pretty text-cybm-muted">
            {summary}
          </p>
        </div>
        {live ? (
          <div>
            <p className="text-[15px] leading-[21px] text-cybm-muted">
              Puja actual
            </p>
            <p className="flex items-baseline gap-2">
              <span className="text-[60px] leading-[63px] font-bold tracking-[-0.03em]">
                {formatPrice(auction.amount)}
              </span>
              <span className="text-[15px] text-cybm-muted">
                {defaultMarket.currency}
              </span>
            </p>
          </div>
        ) : (
          <Countdown seconds={auction.secondsLeft} />
        )}
        <a
          href={href}
          className={cn(buttonVariants({ size: "xl" }), "w-full max-w-96")}
        >
          {live ? "Entrar a la subasta" : "Ver la pieza"}
        </a>
      </div>
    </section>
  );
}
