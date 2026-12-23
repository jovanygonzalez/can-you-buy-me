import { CircleCheck, Eye, TrendingUp, type LucideIcon } from "lucide-react";

import { BidControls } from "@/components/live/bid-controls";
import { BidHistory } from "@/components/live/bid-history";
import { BidNote, type Note } from "@/components/live/bid-note";
import type { Phase, Standing } from "@/components/live/bid-card-frame";
import { StatusStrip, type StripTone } from "@/components/live/status-strip";
import { buttonVariants } from "@/components/ui/button";
import { CLOSED_AT, CLOSES_AT, type Bid } from "@/lib/mock/live";
import {
  FINAL_WINDOW_SECONDS,
  type LiveAuction,
} from "@/lib/mock/use-mock-auction";
import { formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";

const HOUR = 3600;

function formatClock(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/** Los precios largos bajan de tamaño para caber en una línea. */
function priceSize(amount: number, narrow: boolean): string {
  const size = narrow ? amount * 10 : amount;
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
  const { bids, secondsLeft, extended, placeBid } = auction;
  const top = bids[0];
  const closed = phase === "closed";
  const winning = standing === "winning";
  const note = noteFor({ phase, winning, extended });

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
          <span
            className={cn(
              "leading-[63px] font-bold tracking-[-0.03em]",
              priceSize(top.amount, stackedHeader),
            )}
          >
            {formatPrice(top.amount)}
          </span>
          <span className="text-base text-cybm-muted">MXN</span>
        </p>
      </div>

      <div aria-live="polite">
        <StandingStrip closed={closed} standing={standing} leader={top} />
      </div>

      {!closed && (
        <BidControls
          currentAmount={top.amount}
          winning={winning}
          note={note}
          placeBid={placeBid}
        />
      )}
      {closed && (
        <a
          href={winning ? "/account/compras?etapa=falta-direccion" : "#"}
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

      {closed && <BidNote note={note} />}

      <BidHistory bids={bids} closed={closed} />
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
}): Note | null {
  if (phase === "closed") {
    return {
      text: winning
        ? "Te escribiremos para confirmar el cobro y la entrega"
        : "Gracias por participar. No se cobró nada a tu tarjeta",
      tone: "muted",
    };
  }
  if (extended) {
    return { text: "Se agregó tiempo por una nueva puja", tone: "success" };
  }
  if (phase === "final") {
    return { text: "Cada nueva puja regresa el reloj a 2:00", tone: "muted" };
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
  // Al cerrar solo importa si ganaste; "te superaron" ya no es accionable.
  const strip = STRIPS[closed && standing === "outbid" ? "neutral" : standing];

  let text = `Postor ${leader.bidder} va ganando`;
  if (standing === "winning") {
    text = closed ? "Ganaste esta pieza" : "Vas ganando";
  } else if (closed) {
    text = `Ganó Postor ${leader.bidder}`;
  } else if (standing === "outbid") {
    text = "Te superaron";
  }

  return (
    <StatusStrip icon={strip.icon} tone={strip.tone}>
      {text}
    </StatusStrip>
  );
}
