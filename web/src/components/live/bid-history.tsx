import { Users } from "lucide-react";
import { useId, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { formatPrice, formatTimeAgo } from "@/lib/format";
import type { Bid } from "@/lib/mock/live";
import { cn } from "@/lib/utils";

const VISIBLE_BIDS = 3;
/** Con menos gente el número desanima en vez de animar. */
const MIN_PEOPLE_SHOWN = 10;

/** Últimas pujas y, al abrirlo, el historial completo con scroll. */
export function BidHistory({ bids, closed }: { bids: Bid[]; closed: boolean }) {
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
            {people} {closed ? "personas pujaron" : "personas pujando"}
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
            {expanded ? "Ver menos" : `Ver las ${bids.length} pujas`}
          </Button>
        )}
      </div>
      <ol
        ref={list}
        id={listId}
        aria-label="Pujas, de la más reciente a la primera"
        data-expanded={expanded || undefined}
        tabIndex={expanded ? 0 : undefined}
      >
        {(expanded ? bids : bids.slice(0, VISIBLE_BIDS)).map((bid) => (
          <BidRow key={bid.amount} bid={bid} />
        ))}
      </ol>
    </div>
  );
}

function BidRow({ bid }: { bid: Bid }) {
  const mine = bid.bidder === null;
  return (
    <li
      className={cn(
        "flex h-12 items-center gap-3 text-base",
        mine && "font-bold",
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
          mine
            ? "bg-cybm-ink text-cybm-primary-ink"
            : "bg-cybm-mist text-cybm-muted",
        )}
      >
        {mine ? "Tú" : bid.bidder}
      </span>
      <span className="min-w-0 flex-1 leading-[22px]">
        {mine ? "Tú" : `Postor ${bid.bidder}`}
        <span className="block text-[13px] leading-[17px] font-normal text-cybm-muted">
          {formatTimeAgo(bid.placedAt)}
        </span>
      </span>
      <span>{formatPrice(bid.amount)}</span>
    </li>
  );
}
