import { useEffect, useState } from "react";

import { ErrorScreen } from "@/components/errors/error-screen";
import { MarketProvider } from "@/components/market-context";
import { defaultCountry, markets, type Country } from "@/lib/market";

/**
 * Hay un solo 404.html para todo el sitio: sale en español y, si la ruta es de
 * Brasil, cambia a portugués en el navegador.
 */
export default function NotFound() {
  const [country, setCountry] = useState<Country>(defaultCountry);
  useEffect(() => {
    if (window.location.pathname.startsWith(`${markets.BR.path}/`)) {
      setCountry("BR");
      document.documentElement.lang = markets.BR.lang;
    }
  }, []);
  return (
    <MarketProvider country={country}>
      <ErrorScreen kind="notFound" />
    </MarketProvider>
  );
}
