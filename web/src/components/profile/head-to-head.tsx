import { ArrowDown, Check } from "lucide-react";

import { StatusStrip } from "@/components/live/status-strip";
import { SECTION_HEADING } from "@/components/piece/heading";
import type { PieceMap } from "@/components/profile/piece-info";
import { PieceRow } from "@/components/profile/piece-row";
import { formatPrice } from "@/lib/format";
import type { Crossing } from "@/lib/profile";
import { cn } from "@/lib/utils";

interface HeadToHeadProps {
  name: string;
  crossings: Crossing[];
  pieces: PieceMap;
}

function summary(yours: number, theirs: number): string {
  const total = yours + theirs;
  const times = total === 1 ? "una vez" : `${total} veces`;
  const lead = theirs - yours;
  const count = Math.abs(lead) === 1 ? "una" : Math.abs(lead);
  const score =
    lead === 0
      ? "Van iguales."
      : lead > 0
        ? `Te lleva ${count}.`
        : `Le llevas ${count}.`;
  return `Han pujado por la misma pieza ${times}. ${score}`;
}

/** El marcador entre tú y el dueño del perfil. */
export function HeadToHead({ name, crossings, pieces }: HeadToHeadProps) {
  const yours = crossings.filter((c) => c.yourBid > c.theirBid).length;
  const theirs = crossings.length - yours;

  return (
    <section aria-labelledby="cruces" className="flex flex-col gap-8">
      <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-6">
        <div className="flex flex-col gap-2">
          <h2 id="cruces" className={SECTION_HEADING}>
            Tú contra {name}
          </h2>
          <p className="leading-[25px] text-cybm-muted">
            {summary(yours, theirs)}
          </p>
        </div>
        <div
          role="img"
          aria-label={`Tú ganaste ${yours}, ${name} ganó ${theirs}`}
          className="flex items-center gap-3.5 font-semibold"
        >
          <span>Tú</span>
          <Score>{yours}</Score>
          <span className="flex w-29 gap-1 overflow-hidden rounded-full">
            {crossings.map(({ pieceId }, i) => (
              <span
                key={pieceId}
                className={cn(
                  "h-3 flex-1",
                  i < yours ? "bg-cybm-success" : "bg-cybm-ink",
                )}
              />
            ))}
          </span>
          <Score>{theirs}</Score>
          <span>{name}</span>
        </div>
      </div>
      <ul className="border-b border-cybm-border">
        {crossings.map(({ pieceId, closedAt, yourBid, theirBid }) => {
          const won = yourBid > theirBid;
          const difference = formatPrice(Math.abs(yourBid - theirBid));
          return (
            <PieceRow
              key={pieceId}
              pieceId={pieceId}
              piece={pieces[pieceId]}
              closedAt={closedAt}
              amounts={[
                { label: "Tu última puja", value: yourBid, won },
                { label: "La suya", value: theirBid, won: !won },
              ]}
            >
              <StatusStrip
                icon={won ? Check : ArrowDown}
                tone={won ? "success" : "danger"}
              >
                {won
                  ? `Ganaste por ${difference}`
                  : `Te faltaron ${difference}`}
              </StatusStrip>
            </PieceRow>
          );
        })}
      </ul>
    </section>
  );
}

function Score({ children }: { children: number }) {
  return (
    <span className="text-[32px] leading-9 font-bold tracking-[-0.02em]">
      {children}
    </span>
  );
}
