import { useEffect, useRef, useState } from "react";

import { BidCard } from "@/components/live/bid-card";
import { BidCardFrame, type Phase } from "@/components/live/bid-card-frame";
import {
  CARD_STYLES,
  PLAIN_STYLES,
  type CardArt,
  type CardStyle,
  type Palette,
} from "@/components/live/card-style";
import { Fireworks } from "@/components/live/fireworks";
import { MarketProvider, useMarket } from "@/components/market-context";
import { FINAL_WINDOW_SECONDS, type LiveAuction } from "@/lib/live-auction";
import type { Country } from "@/lib/market";
import { DEFAULT_MOMENT, MOMENTS } from "@/lib/mock/live";
import { useMockAuction } from "@/lib/mock/use-mock-auction";
import { readParam } from "@/lib/url-param";
import { useLiveAuction } from "@/lib/use-live-auction";

interface CardLook {
  estilo: CardStyle;
  palette: Palette;
  art?: CardArt;
}

interface BidPanelProps extends CardLook {
  auctionId: number;
  country: Country;
}

function phaseOf({ status, secondsLeft }: LiveAuction): Phase {
  if (status !== "open") return status;
  // En 0:00 sigue abierta hasta que el servidor declare el cierre.
  return secondsLeft <= FINAL_WINDOW_SECONDS ? "final" : "open";
}

/**
 * Isla de puja de /drops/[id]. Se monta con client:only porque el precio y el
 * estado solo existen en el navegador. En desarrollo, `?momento=` muestra una
 * subasta simulada y `?estilo=` cambia el estilo elegido por el subastador.
 */
export default function BidPanel({
  auctionId,
  country,
  estilo,
  palette,
  art,
}: BidPanelProps) {
  const [cardStyle] = useState(() =>
    readParam<CardStyle>("estilo", art ? CARD_STYLES : PLAIN_STYLES, estilo),
  );
  const look = { estilo: cardStyle, palette, art };
  const simulated =
    import.meta.env.DEV &&
    new URLSearchParams(window.location.search).has("momento");

  return (
    <MarketProvider country={country}>
      {simulated ? (
        <SimulatedPanel country={country} {...look} />
      ) : (
        <LivePanel auctionId={auctionId} {...look} />
      )}
    </MarketProvider>
  );
}

function SimulatedPanel({ country, ...look }: CardLook & { country: Country }) {
  const [moment] = useState(() =>
    readParam("momento", MOMENTS, DEFAULT_MOMENT),
  );
  return <AuctionPanel auction={useMockAuction(country, moment)} {...look} />;
}

function LivePanel({ auctionId, ...look }: CardLook & { auctionId: number }) {
  const { t } = useMarket();
  const { auction, failed } = useLiveAuction(auctionId);
  if (auction) return <AuctionPanel auction={auction} {...look} />;
  return (
    <BidCardFrame
      {...look}
      phase="upcoming"
      standing="neutral"
      pulsing={false}
      celebrating={false}
    >
      <p
        role="status"
        className="flex min-h-[320px] items-center justify-center p-6 text-center text-cybm-muted max-[900px]:min-h-28"
      >
        {failed ? t.connection.failed : t.connection.loading}
      </p>
    </BidCardFrame>
  );
}

function AuctionPanel({
  auction,
  ...look
}: CardLook & { auction: LiveAuction }) {
  const [celebrating, setCelebrating] = useState(false);
  const phase = phaseOf(auction);
  const { standing, pulsing } = auction;

  // Solo se celebra si el cierre ocurre con la página abierta.
  const previousPhase = useRef(phase);
  useEffect(() => {
    const justClosed = previousPhase.current !== "closed" && phase === "closed";
    previousPhase.current = phase;
    if (justClosed && standing === "winning") setCelebrating(true);
  }, [phase, standing]);

  return (
    <>
      <BidCardFrame
        {...look}
        phase={phase}
        standing={standing}
        pulsing={pulsing}
        celebrating={celebrating}
      >
        <BidCard
          auction={auction}
          phase={phase}
          stackedHeader={look.estilo === "vitrina"}
        />
      </BidCardFrame>
      {celebrating && <Fireworks onDone={() => setCelebrating(false)} />}
    </>
  );
}
