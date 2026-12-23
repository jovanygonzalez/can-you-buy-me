import { Users } from "lucide-react";
import { useId, useRef, useState } from "react";

import { BidRow } from "@/components/live/bid-row";
import { useMarket } from "@/components/market-context";
import { Button } from "@/components/ui/button";
import { formatTimeAgo } from "@/lib/format";
import type { Bid } from "@/lib/live-auction";

const VISIBLE_BIDS = 3;
/** Con menos gente el número desanima en vez de animar. */
const MIN_PEOPLE_SHOWN = 10;

/** Últimas pujas y, al abrirlo, el historial completo con scroll. */
export function BidHistory({ bids, closed }: { bids: Bid[]; closed: boolean }) {
  const { t } = useMarket();
  const [expanded, setExpanded] = useState(false);
  const list = useRef<HTMLOListElement>(null);
  const listId = useId();
  const people = new Set(bids.map((bid) => bid.bidder)).size;

  function toggle() {
    if (list.current) list.current.scrollTop = 0;
    setExpanded(!expanded);
  }

  return (
    <div className="bid-history border-t border-cybm-border">
      <div className="flex min-h-13 items-center justify-between gap-3 text-[15px] leading-[21px]">
        {people >= MIN_PEOPLE_SHOWN && (
          <span className="flex items-center gap-2 font-semibold">
            <Users
              aria-hidden="true"
              className="size-5 shrink-0"
              strokeWidth={1.7}
            />
            {closed ? t.bid.peopleBid(people) : t.bid.peopleBidding(people)}
          </span>
        )}
        {bids.length > VISIBLE_BIDS && (
          <Button
            variant="link"
            aria-expanded={expanded}
            aria-controls={listId}
            onClick={toggle}
            className="ml-auto px-0 text-[15px] font-semibold underline underline-offset-3"
          >
            {expanded ? t.bid.showLess : t.bid.showAll(bids.length)}
          </Button>
        )}
      </div>
      <ol
        ref={list}
        id={listId}
        aria-label={t.bid.history}
        data-expanded={expanded || undefined}
        tabIndex={expanded ? 0 : undefined}
      >
        {(expanded ? bids : bids.slice(0, VISIBLE_BIDS)).map((bid) => {
          return (
            <BidRow
              key={bid.amount}
              badge={bid.bidder ?? t.bid.you}
              name={bid.bidder === null ? t.bid.you : t.bid.bidder(bid.bidder)}
              time={formatTimeAgo(bid.placedAt, t.timeAgo)}
              amount={bid.amount}
              mine={bid.bidder === null}
            />
          );
        })}
      </ol>
    </div>
  );
}
