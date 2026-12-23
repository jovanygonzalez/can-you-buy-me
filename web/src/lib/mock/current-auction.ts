import { useEffect, useState } from "react";

import { defaultCountry, type Country } from "@/lib/market";
import { DEFAULT_MOMENT, initialBids, secondsLeftIn } from "@/lib/mock/live";
import { readParam } from "@/lib/url-param";

/** Estados del catálogo y la landing que se pueden ver con `?subasta=`. */
const STATES = ["en-vivo", "proxima", "cerrada", "sin-subasta"] as const;

const OPENING = { weekday: 4, hour: 20 };

/** Los relojes parten de aquí para que coincidan aunque se monten después. */
const PAGE_LOADED_AT = Date.now();

export type CurrentAuctionState =
  | {
      status: "live";
      amount: number;
      /** Postor que va ganando; `null` si eres tú. */
      bidder: number | null;
      secondsLeft: number;
    }
  | { status: "upcoming"; opensAt: Date; secondsLeft: number }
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
 * Subasta en curso o siguiente, simulada. Solo se monta en el navegador: el
 * precio y el estado nunca van en el HTML. Coincide con lo que abre la página
 * de la pieza. `?subasta=` cambia el país de la página, no los demás.
 */
export function useCurrentAuction(
  country: Country = defaultCountry,
  pageCountry: Country = country,
): CurrentAuctionState {
  const [state] = useState(() =>
    country === pageCountry
      ? readParam("subasta", STATES, "en-vivo")
      : "en-vivo",
  );
  const [{ amount, bidder }] = useState(
    () => initialBids(country, DEFAULT_MOMENT)[0],
  );
  const [target] = useState(() =>
    state === "proxima"
      ? nextOpening()
      : PAGE_LOADED_AT + secondsLeftIn(country, DEFAULT_MOMENT) * 1000,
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
      : { status: "upcoming", opensAt: new Date(target), secondsLeft };
  }
  return state === "cerrada" || secondsLeft === 0
    ? { status: "closed", finalPrice: amount, bidder }
    : { status: "live", amount, bidder, secondsLeft };
}
