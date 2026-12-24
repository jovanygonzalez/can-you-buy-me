import { CircleCheck, Eye, TrendingUp, type LucideIcon } from "lucide-react";
import { useRef, type ReactNode } from "react";

import { AddressGate } from "@/components/live/address-gate";
import { BidControls } from "@/components/live/bid-controls";
import { BidHistory } from "@/components/live/bid-history";
import { BidNote, type Note } from "@/components/live/bid-note";
import type { Phase } from "@/components/live/bid-card-frame";
import { BidRejected } from "@/components/live/bid-rejected";
import { ConnectionNotice } from "@/components/live/connection-notice";
import { StatusStrip, type StripTone } from "@/components/live/status-strip";
import { useMarket } from "@/components/market-context";
import { buttonVariants } from "@/components/ui/button";
import type { Address } from "@/lib/address";
import { isAuthenticated } from "@/lib/auth";
import { bidderHref, bidderName, type Bidder } from "@/lib/bidder";
import {
  closingParts,
  formatPrice,
  formatShortWeekday,
  formatTime,
} from "@/lib/format";
import {
  FINAL_WINDOW_SECONDS,
  type LiveAuction,
  type Standing,
} from "@/lib/live-auction";
import { defaultCountry, marketPath, type Market } from "@/lib/market";
import type { Messages } from "@/lib/messages";
import { bidReturnUrl, loginPath } from "@/lib/next-path";
import { cn } from "@/lib/utils";

/** Los precios largos bajan de tamaño para caber en una línea. */
function priceSize(amount: number, market: Market, narrow: boolean): string {
  const size = narrow || market.symbol.length > 1 ? amount * 10 : amount;
  if (size >= 1_000_000) return "text-[44px]";
  return size >= 100_000 ? "text-[52px]" : "text-[60px]";
}

/** Dirección de quien puja en el país de la subasta. */
export interface DeliveryAddress {
  /** Se sabe que no tiene. */
  missing: boolean;
  save: (address: Address) => Promise<void>;
}

interface BidCardProps {
  auction: LiveAuction;
  address: DeliveryAddress;
  /** Se agregan a la URL a la que se vuelve después de entrar. */
  returnParams?: Record<string, string>;
  phase: Phase;
  /** Apila estado y reloj a la izquierda; Vitrina ocupa la esquina derecha. */
  stackedHeader: boolean;
}

/** Contenido del card de puja, igual en todos los estilos. */
export function BidCard({
  auction,
  address,
  returnParams,
  phase,
  stackedHeader,
}: BidCardProps) {
  const { country, market, t } = useMarket();
  const { price, leader, standing, connection, rejection, bids } = auction;
  const controls = useRef<HTMLDivElement>(null);
  const closed = phase === "closed";
  const canBid = phase === "open" || phase === "final";
  const winning = standing === "winning";
  const note = noteFor({ phase, winning, extended: auction.extended, t });
  // Quien ya pujó tenía dirección.
  const gated =
    market.addressToBid && address.missing && canBid && standing === "neutral";

  // Mis compras todavía solo existe para México.
  const showPurchase = winning && country === defaultCountry;

  /** Sin sesión lleva a entrar; al volver el monto queda listo, sin enviarse. */
  function bid(amount: number) {
    if (isAuthenticated()) {
      auction.placeBid(amount);
      return;
    }
    window.location.assign(loginPath(bidReturnUrl(amount, returnParams)));
  }

  return (
    <div className="relative flex flex-col gap-4 p-6 max-[900px]:gap-2.5 max-[900px]:p-4">
      <CardHeader phase={phase} auction={auction} stacked={stackedHeader} />

      <div>
        <p className="text-[15px] leading-[21px] text-cybm-muted">
          {leader === null
            ? t.bid.opening
            : closed
              ? t.bid.final
              : t.bid.current}
        </p>
        <p className="flex items-baseline gap-2.5">
          <span
            className={cn(
              "leading-[63px] font-bold tracking-[-0.03em]",
              priceSize(price, market, stackedHeader),
            )}
          >
            {formatPrice(price, market)}
          </span>
          <span className="text-base text-cybm-muted">{market.currency}</span>
        </p>
      </div>

      {rejection ? (
        <BidRejected reason={rejection} amount={price} />
      ) : connection !== "live" ? (
        <ConnectionNotice status={connection} />
      ) : (
        !gated && (
          <div aria-live="polite">
            <StandingStrip phase={phase} standing={standing} leader={leader} />
          </div>
        )
      )}

      {canBid && (
        <div ref={controls} tabIndex={-1} className="outline-none">
          {gated ? (
            <AddressGate
              onSave={address.save}
              onClosed={() => controls.current?.focus()}
            />
          ) : (
            <BidControls
              currentAmount={price}
              hasBids={leader !== null}
              minRaise={auction.minRaise}
              winning={winning}
              sending={auction.sending}
              note={note}
              placeBid={bid}
            />
          )}
        </div>
      )}
      {closed && (
        <a
          href={
            showPurchase ? "/account/compras" : marketPath(country, "/drops")
          }
          className={cn(
            buttonVariants({
              size: "xl",
              variant: showPurchase ? "default" : "outline",
            }),
            !showPurchase && "border-cybm-ink",
          )}
        >
          {showPurchase ? t.bid.myPurchase : t.bid.upcoming}
        </a>
      )}

      {closed && <BidNote note={note} />}

      {bids.length > 0 && <BidHistory bids={bids} closed={closed} />}
    </div>
  );
}

function noteFor({
  phase,
  winning,
  extended,
  t,
}: {
  phase: Phase;
  winning: boolean;
  extended: boolean;
  t: Messages;
}): Note | null {
  if (phase === "closed") {
    return {
      text: winning ? t.bid.afterWin : t.bid.afterLoss,
      tone: "muted",
    };
  }
  if (extended) {
    return { text: t.bid.extended, tone: "success" };
  }
  if (phase === "final") {
    return { text: t.bid.finalMinutes, tone: "muted" };
  }
  return null;
}

function CardHeader({
  phase,
  auction,
  stacked,
}: {
  phase: Phase;
  auction: LiveAuction;
  stacked: boolean;
}) {
  const { market, t } = useMarket();
  const { secondsLeft, opensAt, closesAt } = auction;
  const closed = phase === "closed";
  const upcoming = phase === "upcoming";
  const final = phase === "final";
  const closing =
    !closed && !upcoming && closesAt
      ? closingParts(closesAt, secondsLeft, t.status, market)
      : null;

  return (
    <div
      className={cn(
        "relative -mt-2 flex min-h-11 text-[15px] leading-[21px]",
        stacked
          ? "flex-col items-start justify-center"
          : "items-center justify-between",
        stacked && final && "pb-2",
      )}
    >
      <span className="flex items-center gap-2 font-semibold">
        <span
          aria-hidden="true"
          className={cn(
            "size-[9px] rounded-full",
            closed || upcoming ? "bg-cybm-idle" : "bg-cybm-ink",
          )}
        />
        {closed
          ? t.status.closed
          : upcoming
            ? t.status.upcoming
            : t.status.live}
      </span>

      <span
        className={cn("text-cybm-muted", final && "flex items-baseline gap-2")}
      >
        {closed && closesAt && t.status.endedAt(formatTime(closesAt, market))}
        {/* La apertura es manual: una hora que ya pasó no dice nada. */}
        {upcoming &&
          opensAt &&
          opensAt.getTime() > Date.now() &&
          t.status.opensOn(
            `${formatShortWeekday(opensAt, market).toLowerCase()}, ${formatTime(opensAt, market)}`,
          )}
        {closing && !closing.ticking && `${closing.label}, ${closing.value}`}
        {closing?.ticking && (
          <>
            {closing.label}{" "}
            <span
              className={cn(
                "font-bold text-cybm-ink",
                final && "text-[32px] leading-9 tracking-[-0.02em]",
              )}
            >
              {closing.value}
            </span>
          </>
        )}
      </span>

      {final && (
        <span
          aria-hidden="true"
          className={cn(
            "absolute bottom-0 left-0 h-[3px] overflow-hidden rounded-xs bg-cybm-border",
            stacked ? "right-28" : "right-0",
          )}
        >
          <span
            className="block h-full bg-cybm-ink"
            style={{ width: `${(secondsLeft / FINAL_WINDOW_SECONDS) * 100}%` }}
          />
        </span>
      )}
    </div>
  );
}

const STRIPS: Record<Standing, { icon: LucideIcon; tone: StripTone }> = {
  neutral: { icon: Eye, tone: "neutral" },
  winning: { icon: CircleCheck, tone: "success" },
  outbid: { icon: TrendingUp, tone: "danger" },
};

/** "Ganó Postor 52", con enlace a su perfil. */
function WonBy({ winner }: { winner: Bidder }) {
  const { t } = useMarket();
  return (
    <>
      Ganó{" "}
      <a
        href={bidderHref(winner.id)}
        className="underline underline-offset-4 hover:text-cybm-muted"
      >
        {bidderName(winner, t)}
      </a>
    </>
  );
}

function StandingStrip({
  phase,
  standing,
  leader,
}: {
  phase: Phase;
  standing: Standing;
  leader: LiveAuction["leader"];
}) {
  const { country, t } = useMarket();
  const closed = phase === "closed";
  // Al cerrar solo importa si ganaste; "te superaron" ya no es accionable.
  const strip = STRIPS[closed && standing === "outbid" ? "neutral" : standing];

  let text: ReactNode;
  if (phase === "upcoming") {
    text = t.bid.notOpen;
  } else if (leader === null) {
    text = closed ? t.bid.endedWithoutBids : t.bid.noBids;
  } else if (leader === "me") {
    text = closed ? t.bid.won : t.bid.winning;
  } else if (closed) {
    // Los perfiles todavía solo existen para México.
    text =
      country === defaultCountry ? (
        <WonBy winner={leader} />
      ) : (
        t.bid.wonBy(bidderName(leader, t))
      );
  } else if (standing === "outbid") {
    text = t.bid.outbid;
  } else {
    text = t.bid.leading(bidderName(leader, t));
  }

  return (
    <StatusStrip icon={strip.icon} tone={strip.tone}>
      {text}
    </StatusStrip>
  );
}
