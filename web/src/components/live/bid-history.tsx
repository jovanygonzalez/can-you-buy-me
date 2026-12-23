import { Users } from "lucide-react";
import { useId, useRef, useState } from "react";

import { BidRow } from "@/components/live/bid-row";
import { Button } from "@/components/ui/button";
import { formatTimeAgo } from "@/lib/format";
import type { Bid } from "@/lib/mock/live";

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
        {(expanded ? bids : bids.slice(0, VISIBLE_BIDS)).map((bid) => {
          const mine = bid.bidder === null;
          return (
            <BidRow
              key={bid.amount}
              badge={mine ? "Tú" : bid.bidder}
              name={mine ? "Tú" : `Postor ${bid.bidder}`}
              time={formatTimeAgo(bid.placedAt)}
              amount={bid.amount}
              mine={mine}
            />
          );
        })}
      </ol>
    </div>
  );
}
