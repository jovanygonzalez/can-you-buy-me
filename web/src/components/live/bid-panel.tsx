import { useEffect, useRef, useState } from "react";

import { BidCard } from "@/components/live/bid-card";
import {
  BidCardFrame,
  type Phase,
  type Standing,
} from "@/components/live/bid-card-frame";
import {
  CARD_STYLES,
  type CardArt,
  type CardStyle,
  type Palette,
} from "@/components/live/card-style";
import { Fireworks } from "@/components/live/fireworks";
import { DEFAULT_MOMENT, MOMENTS, type Bid } from "@/lib/mock/live";
import {
  FINAL_WINDOW_SECONDS,
  useMockAuction,
} from "@/lib/mock/use-mock-auction";

interface BidPanelProps {
  /** Estilo elegido por el subastador; `?estilo=` lo cambia en el mock. */
  estilo: CardStyle;
  palette: Palette;
  art: CardArt;
}

/** Lee un parámetro de la URL; si no es una opción válida usa `fallback`. */
function readParam<T extends string>(
  name: string,
  options: readonly T[],
  fallback: T,
): T {
  const value = new URLSearchParams(window.location.search).get(name);
  return options.find((option) => option === value) ?? fallback;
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
export default function BidPanel({ estilo, palette, art }: BidPanelProps) {
  const [moment] = useState(() =>
    readParam("momento", MOMENTS, DEFAULT_MOMENT),
  );
  const [cardStyle] = useState(() => readParam("estilo", CARD_STYLES, estilo));
  const [celebrating, setCelebrating] = useState(false);

  const auction = useMockAuction(moment);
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
    <>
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
    </>
  );
}
