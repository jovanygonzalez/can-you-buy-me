import { useId, useState } from "react";

import { BidRow } from "@/components/live/bid-row";
import type { Palette } from "@/components/live/card-style";
import { Button } from "@/components/ui/button";
import { bidderBadge, bidderHref, bidderName, type Bidder } from "@/lib/bidder";
import { formatPrice } from "@/lib/format";
import { defaultCountry, defaultMarket } from "@/lib/market";
import { messages } from "@/lib/messages";

import "../piece-border.css";

const VISIBLE_BIDS = 3;

// Esta página solo está en español.
const t = messages[defaultCountry];

interface ResultBid {
  bidder: Bidder;
  /** "9:03 p.m." */
  time: string;
  amount: number;
}

interface ClosedResultProps {
  palette: Palette;
  /** "7 dic 2026, 9:04 p.m." */
  closedOn: string;
  finalPrice: number;
  /** De la más reciente a la primera; la primera ganó. */
  bids: ResultBid[];
}

/** Cómo terminó una subasta cerrada. */
export default function ClosedResult({
  palette,
  closedOn,
  finalPrice,
  bids,
}: ClosedResultProps) {
  return (
    <aside
      aria-label="Resultado de la subasta"
      data-paleta={palette}
      data-relleno="surface"
      className="piece-border rounded-cybm-card px-6 pt-6 pb-3 shadow-cybm-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3 leading-[22px]">
        <span className="flex items-center gap-2 font-semibold">
          <span
            aria-hidden="true"
            className="size-[9px] rounded-full bg-cybm-idle"
          />
          Cerrada
        </span>
        <span className="text-[15px] leading-[21px] text-cybm-muted">
          {closedOn}
        </span>
      </div>
      <div className="mt-5 text-[15px] leading-[21px] text-cybm-muted">
        <p>Precio final</p>
        <p className="flex items-baseline gap-2">
          <span className="text-[60px] leading-[63px] font-bold tracking-[-0.03em] text-cybm-ink">
            {formatPrice(finalPrice)}
          </span>
          {defaultMarket.currency}
        </p>
        <p className="mt-2">
          Ganó{" "}
          <a
            href={bidderHref(bids[0].bidder.id)}
            className="font-semibold text-cybm-ink underline underline-offset-4 hover:text-cybm-muted"
          >
            {bidderName(bids[0].bidder, t)}
          </a>
        </p>
      </div>
      <ClosedBids bids={bids} />
    </aside>
  );
}

function ClosedBids({ bids }: { bids: ResultBid[] }) {
  const [expanded, setExpanded] = useState(false);
  const listId = useId();

  return (
    <div className="mt-5 border-t border-cybm-border">
      <div className="flex min-h-13 items-center justify-between gap-3 text-[15px] leading-[21px]">
        <h2 className="font-semibold">
          {bids.length} {bids.length === 1 ? "puja" : "pujas"}
        </h2>
        {bids.length > VISIBLE_BIDS && (
          <Button
            variant="link"
            aria-expanded={expanded}
            aria-controls={listId}
            onClick={() => setExpanded(!expanded)}
            className="px-0 text-[15px] font-semibold underline underline-offset-3"
          >
            {expanded ? "Ver menos" : "Ver todas"}
          </Button>
        )}
      </div>
      <ol
        id={listId}
        aria-label="Pujas, de la última a la primera"
        tabIndex={expanded ? 0 : undefined}
        className="max-h-[336px] overflow-y-auto"
      >
        {(expanded ? bids : bids.slice(0, VISIBLE_BIDS)).map((bid) => (
          <BidRow
            key={bid.amount}
            badge={bidderBadge(bid.bidder)}
            name={bidderName(bid.bidder, t)}
            href={bidderHref(bid.bidder.id)}
            time={bid.time}
            amount={bid.amount}
          />
        ))}
      </ol>
    </div>
  );
}
