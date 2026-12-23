import { CircleCheck, Eye, TrendingUp, type LucideIcon } from "lucide-react";
import { useRef, useState } from "react";

import { AddressGate } from "@/components/live/address-gate";
import { BidControls } from "@/components/live/bid-controls";
import { BidHistory } from "@/components/live/bid-history";
import { BidNote, type Note } from "@/components/live/bid-note";
import type { Phase, Standing } from "@/components/live/bid-card-frame";
import { StatusStrip, type StripTone } from "@/components/live/status-strip";
import { useMarket } from "@/components/market-context";
import { buttonVariants } from "@/components/ui/button";
import { isAuthenticated } from "@/lib/auth";
import { SETUPS, type Bid } from "@/lib/mock/live";
import {
  FINAL_WINDOW_SECONDS,
  type LiveAuction,
} from "@/lib/mock/use-mock-auction";
import { formatClock, formatPrice } from "@/lib/format";
import { defaultCountry, marketPath, type Market } from "@/lib/market";
import type { Messages } from "@/lib/messages";
import { bidReturnUrl, loginPath } from "@/lib/next-path";
import { readParam } from "@/lib/url-param";
import { cn } from "@/lib/utils";

const HOUR = 3600;

/** Los precios largos bajan de tamaño para caber en una línea. */
function priceSize(amount: number, market: Market, narrow: boolean): string {
  const size = narrow || market.symbol.length > 1 ? amount * 10 : amount;
  if (size >= 1_000_000) return "text-[44px]";
  return size >= 100_000 ? "text-[52px]" : "text-[60px]";
}

interface BidCardProps {
  auction: LiveAuction;
  phase: Phase;
  standing: Standing;
  /** Apila estado y reloj a la izquierda; Vitrina ocupa la esquina derecha. */
  stackedHeader: boolean;
}

/** Contenido del card de puja, igual en todos los estilos. */
export function BidCard({
  auction,
  phase,
  standing,
  stackedHeader,
}: BidCardProps) {
  const { country, market, t } = useMarket();
  const { bids, secondsLeft, extended, placeBid } = auction;
  // Simulado: la dirección vive en memoria, igual que las pujas.
  const [hasAddress, setHasAddress] = useState(
    () =>
      !market.addressToBid ||
      readParam("direccion", ["falta", "guardada"], "falta") === "guardada",
  );
  const controls = useRef<HTMLDivElement>(null);
  const top = bids[0];
  const closed = phase === "closed";
  const winning = standing === "winning";
  const note = noteFor({ phase, winning, extended, t });
  // Quien ya pujó tenía dirección.
  const gated = !closed && !hasAddress && standing === "neutral";

  // Mis compras todavía solo existe para México.
  const showPurchase = winning && country === defaultCountry;

  /** Sin sesión lleva a entrar; al volver el monto queda listo, sin enviarse. */
  function bid(amount: number) {
    if (isAuthenticated()) {
      placeBid(amount);
      return;
    }
    // La dirección vive en memoria: se avisa en la URL para no pedirla otra vez.
    const kept = market.addressToBid ? { direccion: "guardada" } : undefined;
    window.location.assign(loginPath(bidReturnUrl(amount, kept)));
  }

  return (
    <div className="relative flex flex-col gap-4 p-6 max-[900px]:gap-2.5 max-[900px]:p-4">
      <CardHeader
        phase={phase}
        secondsLeft={secondsLeft}
        stacked={stackedHeader}
      />

      <div>
        <p className="text-[15px] leading-[21px] text-cybm-muted">
          {closed ? t.bid.final : t.bid.current}
        </p>
        <p className="flex items-baseline gap-2.5">
          <span
            className={cn(
              "leading-[63px] font-bold tracking-[-0.03em]",
              priceSize(top.amount, market, stackedHeader),
            )}
          >
            {formatPrice(top.amount, market)}
          </span>
          <span className="text-base text-cybm-muted">
            {market.currency}
          </span>
        </p>
      </div>

      {!gated && (
        <div aria-live="polite">
          <StandingStrip closed={closed} standing={standing} leader={top} />
        </div>
      )}

      {!closed && (
        <div ref={controls} tabIndex={-1} className="outline-none">
          {gated ? (
            <AddressGate
              onSaved={() => setHasAddress(true)}
              onClosed={() => controls.current?.focus()}
            />
          ) : (
            <BidControls
              currentAmount={top.amount}
              winning={winning}
              note={note}
              placeBid={bid}
            />
          )}
        </div>
      )}
      {closed && (
        <a
          href={
            showPurchase
              ? "/account/compras?etapa=pago-en-proceso"
              : marketPath(country, "/drops")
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

      <BidHistory bids={bids} closed={closed} />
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
  secondsLeft,
  stacked,
}: {
  phase: Phase;
  secondsLeft: number;
  stacked: boolean;
}) {
  const { country, t } = useMarket();
  const { closesAt, closedAt } = SETUPS[country];
  const closed = phase === "closed";
  const final = phase === "final";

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
            closed ? "bg-cybm-idle" : "bg-cybm-ink",
          )}
        />
        {closed ? t.status.closed : t.status.live}
      </span>

      <span
        className={cn("text-cybm-muted", final && "flex items-baseline gap-2")}
      >
        {closed && t.status.endedAt(closedAt)}
        {!closed && secondsLeft > HOUR && t.status.closesToday(closesAt)}
        {!closed && secondsLeft <= HOUR && (
          <>
            {t.status.closesIn}{" "}
            <span
              className={cn(
                "font-bold text-cybm-ink",
                final && "text-[32px] leading-9 tracking-[-0.02em]",
              )}
            >
              {formatClock(secondsLeft)}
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

function StandingStrip({
  closed,
  standing,
  leader,
}: {
  closed: boolean;
  standing: Standing;
  leader: Bid;
}) {
  const { t } = useMarket();
  // Al cerrar solo importa si ganaste; "te superaron" ya no es accionable.
  const strip = STRIPS[closed && standing === "outbid" ? "neutral" : standing];

  let text: string;
  if (leader.bidder === null) {
    text = closed ? t.bid.won : t.bid.winning;
  } else if (closed) {
    text = t.bid.wonBy(leader.bidder);
  } else if (standing === "outbid") {
    text = t.bid.outbid;
  } else {
    text = t.bid.leading(leader.bidder);
  }

  return (
    <StatusStrip icon={strip.icon} tone={strip.tone}>
      {text}
    </StatusStrip>
  );
}
