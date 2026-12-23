import { useMarket } from "@/components/market-context";
import { formatClock, formatWeekdayTime } from "@/lib/format";
import type { CurrentAuctionState } from "@/lib/mock/current-auction";
import { cn } from "@/lib/utils";

type ActiveAuction = Extract<
  CurrentAuctionState,
  { status: "live" | "upcoming" }
>;

/** "En vivo · Cierra en 42:10" o "Próxima · Jueves, 8:00 p.m." */
export function AuctionStatus({ auction }: { auction: ActiveAuction }) {
  const { market, t } = useMarket();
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
        {live ? t.status.live : t.status.upcoming}
      </span>
      <span className="text-cybm-muted">
        {live
          ? `${t.status.closesIn} ${formatClock(auction.secondsLeft)}`
          : formatWeekdayTime(auction.opensAt, market)}
      </span>
    </span>
  );
}
