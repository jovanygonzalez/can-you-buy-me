import { useState } from "react";

import { leaderOf, useAuctionFeed } from "@/lib/auction-feed";
import { getUserId } from "@/lib/auth";
import type { Bidder } from "@/lib/bidder";
import { currentAuctionIds } from "@/lib/current-auction-ids";
import { defaultCountry, type Country } from "@/lib/market";
import { useMockCurrentAuction } from "@/lib/mock/current-auction";

/** Quién va ganando o ganó; "me" si eres tú y `null` si nadie pujó. */
type Leader = Bidder | "me" | null;

export type CurrentAuctionState =
  | { status: "loading" }
  /** No se pudo leer; se sigue intentando. */
  | { status: "failed" }
  | {
      status: "live";
      /** La puja más alta o, sin pujas, el precio de salida. */
      amount: number;
      bidder: Leader;
      closesAt: Date;
      secondsLeft: number;
    }
  /** `opensAt` es null si no hay fecha o ya pasó: la apertura es manual. */
  | { status: "upcoming"; opensAt: Date | null; secondsLeft: number }
  /** Recién terminada, mientras no se anuncia la siguiente. */
  | { status: "closed"; finalPrice: number; bidder: Leader }
  | { status: "none" };

/**
 * Subasta en curso o siguiente de un país, para la landing, el catálogo y el
 * selector de país. Solo en el navegador. En desarrollo, `?subasta=` la
 * reemplaza por una simulada.
 */
export function useCurrentAuction(
  country: Country = defaultCountry,
  pageCountry: Country = country,
): CurrentAuctionState {
  const [simulated] = useState(
    () =>
      import.meta.env.DEV &&
      new URLSearchParams(window.location.search).has("subasta"),
  );
  // No cambia mientras la página está abierta: el orden de los hooks es fijo.
  return simulated
    ? useMockCurrentAuction(country, pageCountry)
    : useRealCurrentAuction(country);
}

function useRealCurrentAuction(country: Country): CurrentAuctionState {
  const { data, problem, secondsLeft } = useAuctionFeed(
    currentAuctionIds[country],
  );
  const [userId] = useState(getUserId);

  if (!data) {
    if (problem === "missing") return { status: "none" };
    return { status: problem ? "failed" : "loading" };
  }
  const { state, terms } = data;
  const bidder = leaderOf(state, userId);
  const price = state.highestBid || terms.basePrice;
  switch (state.status) {
    case "upcoming":
      return {
        status: "upcoming",
        opensAt: secondsLeft > 0 ? new Date(terms.scheduledAt) : null,
        secondsLeft,
      };
    case "open":
      return {
        status: "live",
        amount: price,
        bidder,
        closesAt: new Date(state.closesAt),
        secondsLeft,
      };
    case "closed":
      return { status: "closed", finalPrice: price, bidder };
  }
}
