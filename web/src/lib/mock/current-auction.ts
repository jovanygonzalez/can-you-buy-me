import { useEffect, useState } from "react";

import { DEFAULT_MOMENT, SECONDS_LEFT, initialBids } from "@/lib/mock/live";
import { readParam } from "@/lib/url-param";

/** Estados del catálogo y la landing que se pueden ver con `?subasta=`. */
const STATES = ["en-vivo", "proxima", "cerrada", "sin-subasta"] as const;

const OPENING = { weekday: 4, hour: 20, label: "Jueves, 8:00 p.m." };

export type CurrentAuctionState =
  | {
      status: "live";
      amount: number;
      /** Postor que va ganando; `null` si eres tú. */
      bidder: number | null;
      secondsLeft: number;
    }
  | { status: "upcoming"; opensAt: string; secondsLeft: number }
  /** Recién terminada, mientras no se anuncia la siguiente. */
  | { status: "closed"; finalPrice: number; bidder: number | null }
  | { status: "none" };

/** El próximo jueves a las 8:00 p.m. */
function nextOpening(): number {
  const now = new Date();
  const date = new Date(now);
  date.setDate(now.getDate() + ((OPENING.weekday - now.getDay() + 7) % 7));
  date.setHours(OPENING.hour, 0, 0, 0);
  if (date <= now) date.setDate(date.getDate() + 7);
  return date.getTime();
}

/**
 * Subasta en curso o siguiente, simulada. Solo se usa en islas client:only: el
 * precio y el estado nunca van en el HTML. Coincide con lo que abre /drops/7.
 */
export function useCurrentAuction(): CurrentAuctionState {
  const [state] = useState(() => readParam("subasta", STATES, "en-vivo"));
  const [{ amount, bidder }] = useState(() => initialBids(DEFAULT_MOMENT)[0]);
  const [target] = useState(() =>
    state === "proxima"
      ? nextOpening()
      : Date.now() + SECONDS_LEFT[DEFAULT_MOMENT] * 1000,
  );
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (state === "sin-subasta" || state === "cerrada") return;
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(tick);
  }, [state]);

  const secondsLeft = Math.max(0, Math.ceil((target - now) / 1000));
  if (state === "sin-subasta") return { status: "none" };
  if (state === "proxima") {
    return secondsLeft === 0
      ? { status: "none" }
      : { status: "upcoming", opensAt: OPENING.label, secondsLeft };
  }
  return state === "cerrada" || secondsLeft === 0
    ? { status: "closed", finalPrice: amount, bidder }
    : { status: "live", amount, bidder, secondsLeft };
}
