import { SECTION_HEADING } from "@/components/piece/heading";
import type { PieceMap } from "@/components/profile/piece-info";
import { PieceRow } from "@/components/profile/piece-row";
import { bidderHref, bidderName } from "@/lib/bidder";
import { messages } from "@/lib/messages";
import type { LostBid } from "@/lib/profile";

interface BidLogProps {
  bids: LostBid[];
  pieces: PieceMap;
}

/** Piezas por las que pujó y ganó alguien más; dice quién, no cuánto le faltó. */
export function BidLog({ bids, pieces }: BidLogProps) {
  return (
    <section aria-labelledby="pujas" className="flex flex-col gap-8">
      <h2 id="pujas" className={SECTION_HEADING}>
        Piezas por las que ha pujado
      </h2>
      <ul className="border-b border-cybm-border">
        {bids.map(({ pieceId, closedAt, lastBid, finalPrice, winner }) => (
          <PieceRow
            key={pieceId}
            pieceId={pieceId}
            piece={pieces[pieceId]}
            closedAt={closedAt}
            amounts={[
              { label: "Su última puja", value: lastBid, won: false },
              { label: "Precio final", value: finalPrice, won: true },
            ]}
          >
            <p className="rounded-cybm bg-cybm-mist px-3.5 py-[11px] leading-[22px] font-semibold">
              Ganó{" "}
              <a
                href={bidderHref(winner.id)}
                className="underline underline-offset-4 hover:text-cybm-muted"
              >
                {bidderName(winner, messages.MX)}
              </a>
            </p>
          </PieceRow>
        ))}
      </ul>
    </section>
  );
}
