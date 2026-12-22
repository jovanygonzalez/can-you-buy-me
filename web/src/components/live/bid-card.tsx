import { CircleCheck, Eye, TrendingUp, type LucideIcon } from "lucide-react";
import { useState } from "react";

import type { Phase, Standing } from "@/components/live/bid-card-frame";
import { Button, buttonVariants } from "@/components/ui/button";
import { CLOSED_AT, CLOSES_AT, type Bid } from "@/lib/mock/live";
import {
  FINAL_WINDOW_SECONDS,
  type LiveAuction,
} from "@/lib/mock/use-mock-auction";
import { cn } from "@/lib/utils";

const RAISES = [100, 200, 500];
const VISIBLE_BIDS = 3;
const HOUR = 3600;

function formatPrice(amount: number): string {
  return `$${amount.toLocaleString("es-MX")}`;
}

function formatClock(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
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
  const [raise, setRaise] = useState(RAISES[0]);
  const { bids, secondsLeft, extended, placeBid } = auction;
  const top = bids[0];
  const closed = phase === "closed";
  const winning = standing === "winning";
  const showExtended = extended && !closed;

  return (
    <div className="relative flex flex-col gap-4 p-6 max-[900px]:gap-2.5 max-[900px]:p-4">
      <CardHeader
        phase={phase}
        secondsLeft={secondsLeft}
        stacked={stackedHeader}
      />

      <div>
        <p className="text-[15px] leading-[21px] text-cybm-muted">
          {closed ? "Precio final" : "Puja actual"}
        </p>
        <p className="flex items-baseline gap-2.5">
          <span className="text-[60px] leading-[63px] font-bold tracking-[-0.03em]">
            {formatPrice(top.amount)}
          </span>
          <span className="text-base text-cybm-muted">MXN</span>
        </p>
      </div>

      <div aria-live="polite">
        <StandingStrip closed={closed} standing={standing} leader={top} />
      </div>

      {!closed && (
        <div className="flex flex-col gap-4 max-[900px]:gap-2.5">
          <div role="group" aria-label="Cuánto subir" className="flex gap-2">
            {RAISES.map((value) => (
              <Button
                key={value}
                variant="outline"
                aria-pressed={value === raise}
                onClick={() => setRaise(value)}
                className="h-12 flex-1 rounded-(--radius-cybm) text-base font-semibold aria-pressed:border-cybm-ink aria-pressed:inset-ring aria-pressed:inset-ring-cybm-ink"
              >
                + ${value}
              </Button>
            ))}
          </div>
          <Button
            size="xl"
            onClick={() => placeBid(raise)}
            className="w-full bg-(--bid-cta) hover:bg-(--bid-cta)/85"
          >
            {winning ? "Subir mi puja a " : "Pujar "}
            {formatPrice(top.amount + raise)}
          </Button>
        </div>
      )}
      {closed && (
        <a
          href="#"
          className={cn(
            buttonVariants({
              size: "xl",
              variant: winning ? "default" : "outline",
            }),
            !winning && "border-cybm-ink",
          )}
        >
          {winning ? "Ver mi compra" : "Ver próximas subastas"}
        </a>
      )}

      <p
        aria-live="polite"
        className={cn(
          "text-center text-[15px] leading-[21px] text-cybm-muted",
          showExtended && "font-semibold text-cybm-success",
        )}
      >
        {noteFor({ phase, winning, extended: showExtended })}
      </p>

      <ol
        aria-label="Últimas pujas"
        className="bid-history border-t border-cybm-border pt-1.5"
      >
        {bids.slice(0, VISIBLE_BIDS).map((bid) => (
          <BidRow key={bid.amount} bid={bid} />
        ))}
      </ol>
    </div>
  );
}

function noteFor({
  phase,
  winning,
  extended,
}: {
  phase: Phase;
  winning: boolean;
  extended: boolean;
}): string {
  if (phase === "closed") {
    return winning
      ? "Te escribiremos para confirmar el cobro y la entrega"
      : "Gracias por participar. No se cobró nada a tu tarjeta";
  }
  if (extended) return "Se agregó tiempo por una nueva puja";
  if (phase === "final") return "Cada nueva puja regresa el reloj a 2:00";
  return "Solo se cobra a tu tarjeta si ganas";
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
        {closed ? "Cerrada" : "En vivo"}
      </span>

      <span
        className={cn("text-cybm-muted", final && "flex items-baseline gap-2")}
      >
        {closed && `Terminó a las ${CLOSED_AT}`}
        {!closed && secondsLeft > HOUR && `Cierra hoy, ${CLOSES_AT}`}
        {!closed && secondsLeft <= HOUR && (
          <>
            Cierra en{" "}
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

const STRIPS: Record<Standing, { icon: LucideIcon; className: string }> = {
  neutral: { icon: Eye, className: "bg-cybm-mist text-cybm-ink" },
  winning: {
    icon: CircleCheck,
    className: "bg-cybm-success-soft text-cybm-success",
  },
  outbid: {
    icon: TrendingUp,
    className: "bg-cybm-danger-soft text-cybm-danger",
  },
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
  // Al cerrar solo importa si ganaste; "te superaron" ya no es accionable.
  const strip = STRIPS[closed && standing === "outbid" ? "neutral" : standing];
  const Icon = strip.icon;

  let text = `Postor ${leader.bidder} va ganando`;
  if (standing === "winning") {
    text = closed ? "Ganaste esta pieza" : "Vas ganando";
  } else if (closed) {
    text = `Ganó Postor ${leader.bidder}`;
  } else if (standing === "outbid") {
    text = "Te superaron";
  }

  return (
    <p
      className={cn(
        "flex items-center gap-2.5 rounded-cybm px-3.5 py-[11px] text-base leading-[22px] font-semibold",
        strip.className,
      )}
    >
      <Icon aria-hidden="true" className="size-5 shrink-0" strokeWidth={1.7} />
      {text}
    </p>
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
          "flex size-8 items-center justify-center rounded-full text-xs font-semibold",
          mine
            ? "bg-cybm-ink text-cybm-primary-ink"
            : "bg-cybm-mist text-cybm-muted",
        )}
      >
        {mine ? "Tú" : bid.bidder}
      </span>
      <span className="flex-1">{mine ? "Tú" : `Postor ${bid.bidder}`}</span>
      <span>{formatPrice(bid.amount)}</span>
    </li>
  );
}
