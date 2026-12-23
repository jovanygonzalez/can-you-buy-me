import { formatClock } from "@/lib/format";
import type { CurrentAuctionState } from "@/lib/mock/current-auction";
import { cn } from "@/lib/utils";

type ActiveAuction = Extract<
  CurrentAuctionState,
  { status: "live" | "upcoming" }
>;

/** "En vivo · Cierra en 42:10" o "Próxima · Jueves, 8:00 p.m." */
export function AuctionStatus({ auction }: { auction: ActiveAuction }) {
  const live = auction.status === "live";
  return (
    <span className="flex flex-wrap items-center gap-x-3">
      <span className="flex items-center gap-2 font-semibold">
        <span
          aria-hidden="true"
          className={cn(
            "size-[9px] rounded-full",
            live ? "bg-cybm-ink" : "border-[1.5px] border-cybm-ink",
          )}
        />
        {live ? "En vivo" : "Próxima"}
      </span>
      <span className="text-cybm-muted">
        {live
          ? `Cierra en ${formatClock(auction.secondsLeft)}`
          : auction.opensAt}
      </span>
    </span>
  );
}
