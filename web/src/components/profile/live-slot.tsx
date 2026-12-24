import type { ReactNode } from "react";

import { lotLabel, type PieceInfo } from "@/components/profile/piece-info";
import { buttonVariants } from "@/components/ui/button";
import { bidderHref, bidderName } from "@/lib/bidder";
import { closingParts, formatPrice } from "@/lib/format";
import { defaultMarket } from "@/lib/market";
import { messages } from "@/lib/messages";
import type { CurrentAuctionState } from "@/lib/use-current-auction";
import { cn } from "@/lib/utils";

type LiveState = Extract<CurrentAuctionState, { status: "live" }>;

interface LiveSlotProps {
  auction: LiveState;
  lot: number;
  piece: PieceInfo;
  /** De quién es el perfil. */
  profileId: number;
  /** No se ve su colección, así que tampoco se habla de su lugar en ella. */
  shelfHidden: boolean;
}

const t = messages.MX;

/** La subasta en vivo, como un lugar de la repisa que nadie ha ganado todavía. */
export function LiveSlot({
  auction,
  lot,
  piece,
  profileId,
  shelfHidden,
}: LiveSlotProps) {
  const { bidder, amount, closesAt, secondsLeft } = auction;
  const leads = bidder !== null && bidder !== "me" && bidder.id === profileId;
  const closing = closingParts(closesAt, secondsLeft, t.status);

  let leader: ReactNode = t.bid.noBids;
  if (bidder === "me") leader = t.bid.winning;
  else if (leads) leader = t.bid.leading(bidderName(bidder, t));
  else if (bidder) {
    leader = (
      <>
        <a
          href={bidderHref(bidder.id)}
          className="text-cybm-ink underline underline-offset-4 hover:text-cybm-muted"
        >
          {bidderName(bidder, t)}
        </a>{" "}
        va ganando
      </>
    );
  }

  return (
    <section aria-label={t.status.live} className="flex flex-col gap-3.5">
      <div className="relative flex h-80 items-end justify-center rounded-t-cybm-media border-2 border-b-4 border-dashed [border-bottom-style:solid] border-cybm-border-strong border-b-cybm-ink px-4 pt-13">
        <div className="absolute inset-x-4.5 top-4 flex items-center gap-2 leading-[22px] font-semibold">
          <span
            aria-hidden="true"
            className="size-2 rounded-full bg-cybm-success"
          />
          {t.status.live}
          <span className="ml-auto font-normal text-cybm-muted">
            {lotLabel(lot)}
          </span>
        </div>
        <img
          src={piece.photo.src}
          alt={piece.photo.alt}
          className="max-h-[96%] max-w-full object-contain"
        />
      </div>
      <div className="flex flex-col gap-1">
        <h2 className="text-[22px] leading-[27px] font-[650] tracking-[-0.02em] text-balance">
          {leads && !shelfHidden
            ? "Este lugar todavía no es suyo"
            : "Esta pieza todavía no tiene dueño"}
        </h2>
        <p className="text-[15px] leading-[21px] text-cybm-muted">
          {piece.title}. {leader}.
        </p>
      </div>
      <dl className="flex justify-between gap-4 text-[15px] leading-[21px] text-cybm-muted">
        <div>
          <dt>{bidder === null ? t.bid.opening : t.bid.current}</dt>
          <dd className="leading-9">
            <span className="text-[22px] font-bold tracking-[-0.02em] text-cybm-ink">
              {formatPrice(amount)}
            </span>{" "}
            {defaultMarket.currency}
          </dd>
        </div>
        <div className="text-right">
          <dt>{closing.label}</dt>
          <dd
            className={cn(
              "font-bold tracking-[-0.02em] text-cybm-ink",
              closing.ticking ? "text-[32px]" : "text-[22px]",
              "leading-9",
            )}
          >
            {closing.value}
          </dd>
        </div>
      </dl>
      <a
        href={piece.href}
        className={cn(buttonVariants({ size: "xl" }), "w-full")}
      >
        {leads ? "Superar su puja" : t.catalog.enter}
      </a>
    </section>
  );
}
