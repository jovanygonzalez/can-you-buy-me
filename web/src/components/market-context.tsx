import { createContext, useContext, type ReactNode } from "react";

import {
  defaultCountry,
  markets,
  type Country,
  type Market,
} from "@/lib/market";
import { messages, type Messages } from "@/lib/messages";

const CountryContext = createContext<Country>(defaultCountry);

/** País de una isla. El contexto no cruza islas: cada una pone el suyo. */
export function MarketProvider({
  country,
  children,
}: {
  country: Country;
  children: ReactNode;
}) {
  return <CountryContext value={country}>{children}</CountryContext>;
}

/** Moneda, formato y textos del país de la isla; sin proveedor, México. */
export function useMarket(): { country: Country; market: Market; t: Messages } {
  const country = useContext(CountryContext);
  return { country, market: markets[country], t: messages[country] };
}
