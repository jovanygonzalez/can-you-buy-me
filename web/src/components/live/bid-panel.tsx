import { useEffect, useRef, useState } from "react";

import { BidCard } from "@/components/live/bid-card";
import {
  BidCardFrame,
  type Phase,
  type Standing,
} from "@/components/live/bid-card-frame";
import {
  CARD_STYLES,
  PLAIN_STYLES,
  type CardArt,
  type CardStyle,
  type Palette,
} from "@/components/live/card-style";
import { MarketProvider } from "@/components/market-context";
import { Fireworks } from "@/components/live/fireworks";
import type { Country } from "@/lib/market";
import { DEFAULT_MOMENT, MOMENTS, type Bid } from "@/lib/mock/live";
import {
  FINAL_WINDOW_SECONDS,
  useMockAuction,
} from "@/lib/mock/use-mock-auction";
import { readParam } from "@/lib/url-param";

interface BidPanelProps {
  country: Country;
  /** Estilo elegido por el subastador; `?estilo=` lo cambia en el mock. */
  estilo: CardStyle;
  palette: Palette;
  art?: CardArt;
}

function phaseOf(secondsLeft: number): Phase {
  if (secondsLeft <= 0) return "closed";
  return secondsLeft <= FINAL_WINDOW_SECONDS ? "final" : "open";
}

function standingOf(bids: Bid[]): Standing {
  if (bids[0].bidder === null) return "winning";
  return bids.some((bid) => bid.bidder === null) ? "outbid" : "neutral";
}

/**
 * Isla de puja de /drops/[id]. Se monta con client:only porque el precio y el
 * estado solo existen en el navegador.
 */
export default function BidPanel({
  country,
  estilo,
  palette,
  art,
}: BidPanelProps) {
  const [moment] = useState(() =>
    readParam("momento", MOMENTS, DEFAULT_MOMENT),
  );
  const [cardStyle] = useState(() =>
    readParam<CardStyle>("estilo", art ? CARD_STYLES : PLAIN_STYLES, estilo),
  );
  const [celebrating, setCelebrating] = useState(false);

  const auction = useMockAuction(country, moment);
  const phase = phaseOf(auction.secondsLeft);
  const standing = standingOf(auction.bids);

  // Solo se celebra si el cierre ocurre con la página abierta.
  const previousPhase = useRef(phase);
  useEffect(() => {
    const justClosed = previousPhase.current !== "closed" && phase === "closed";
    previousPhase.current = phase;
    if (justClosed && standing === "winning") setCelebrating(true);
  }, [phase, standing]);

  return (
    <MarketProvider country={country}>
      <BidCardFrame
        estilo={cardStyle}
        palette={palette}
        art={art}
        phase={phase}
        standing={standing}
        pulsing={auction.pulsing}
        celebrating={celebrating}
      >
        <BidCard
          auction={auction}
          phase={phase}
          standing={standing}
          stackedHeader={cardStyle === "vitrina"}
        />
      </BidCardFrame>
      {celebrating && <Fireworks onDone={() => setCelebrating(false)} />}
    </MarketProvider>
  );
}
