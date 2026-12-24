import { useEffect, useRef, useState } from "react";

import { ErrorBoundary } from "@/components/errors/error-boundary";
import { BidCard, type DeliveryAddress } from "@/components/live/bid-card";
import { BidCardFrame, type Phase } from "@/components/live/bid-card-frame";
import {
  CARD_STYLES,
  PLAIN_STYLES,
  type CardArt,
  type CardStyle,
  type Palette,
} from "@/components/live/card-style";
import { BidUnavailable } from "@/components/live/bid-unavailable";
import { Fireworks } from "@/components/live/fireworks";
import { MarketProvider, useMarket } from "@/components/market-context";
import { useAddress } from "@/lib/address";
import type { AuctionProblem } from "@/lib/auction-feed";
import { FINAL_WINDOW_SECONDS, type LiveAuction } from "@/lib/live-auction";
import type { Country } from "@/lib/market";
import { DEFAULT_MOMENT, FAILED_MOMENTS, MOMENTS } from "@/lib/mock/live";
import { useMockAuction } from "@/lib/mock/use-mock-auction";
import { isSimulated, readParam } from "@/lib/url-param";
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

  return (
    <MarketProvider country={country}>
      <ErrorBoundary>
        {isSimulated("momento") ? (
          <SimulatedPanel country={country} {...look} />
        ) : (
          <LivePanel auctionId={auctionId} {...look} />
        )}
      </ErrorBoundary>
    </MarketProvider>
  );
}

function SimulatedPanel({ country, ...look }: CardLook & { country: Country }) {
  const [problem] = useState(simulatedProblem);
  return problem ? (
    <EmptyPanel problem={problem} retry={async () => {}} {...look} />
  ) : (
    <SimulatedAuction country={country} {...look} />
  );
}

function simulatedProblem(): AuctionProblem | null {
  const names = Object.keys(FAILED_MOMENTS) as (keyof typeof FAILED_MOMENTS)[];
  const name = readParam<keyof typeof FAILED_MOMENTS | "">(
    "momento",
    names,
    "",
  );
  return name ? FAILED_MOMENTS[name] : null;
}

function SimulatedAuction({
  country,
  ...look
}: CardLook & { country: Country }) {
  const [moment] = useState(() =>
    readParam("momento", MOMENTS, DEFAULT_MOMENT),
  );
  // La dirección vive en memoria, igual que las pujas; `?direccion=` la da por
  // guardada, y así no se pide otra vez al volver de entrar.
  const [saved, setSaved] = useState(
    () => readParam("direccion", ["falta", "guardada"], "falta") === "guardada",
  );
  return (
    <AuctionPanel
      auction={useMockAuction(country, moment)}
      address={{ missing: !saved, save: async () => setSaved(true) }}
      returnParams={{ direccion: "guardada" }}
      {...look}
    />
  );
}

function LivePanel({ auctionId, ...look }: CardLook & { auctionId: number }) {
  const { country, market } = useMarket();
  const { auction, problem, retry } = useLiveAuction(auctionId);
  // Sin sesión todavía no se sabe si falta: se pide al volver de entrar.
  const { address, save } = useAddress(country, market.addressToBid);
  if (auction) {
    return (
      <AuctionPanel
        auction={auction}
        address={{ missing: address === null, save }}
        {...look}
      />
    );
  }
  return <EmptyPanel problem={problem} retry={retry} {...look} />;
}

/** Todavía no hay precio: está cargando o no se pudo leer. */
function EmptyPanel({
  problem,
  retry,
  ...look
}: CardLook & {
  problem: AuctionProblem | null;
  retry: () => Promise<void>;
}) {
  const { t } = useMarket();
  return (
    <BidCardFrame
      {...look}
      phase="upcoming"
      standing="neutral"
      pulsing={false}
      celebrating={false}
    >
      {problem ? (
        <BidUnavailable
          problem={problem}
          onRetry={retry}
          cornerTaken={look.estilo === "vitrina"}
        />
      ) : (
        <p
          role="status"
          className="flex min-h-[340px] items-center justify-center p-6 text-center text-cybm-muted max-[900px]:min-h-28"
        >
          {t.connection.loading}
        </p>
      )}
    </BidCardFrame>
  );
}

function AuctionPanel({
  auction,
  address,
  returnParams,
  ...look
}: CardLook & {
  auction: LiveAuction;
  address: DeliveryAddress;
  returnParams?: Record<string, string>;
}) {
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
          address={address}
          returnParams={returnParams}
          phase={phase}
          stackedHeader={look.estilo === "vitrina"}
        />
      </BidCardFrame>
      {celebrating && <Fireworks onDone={() => setCelebrating(false)} />}
    </>
  );
}
