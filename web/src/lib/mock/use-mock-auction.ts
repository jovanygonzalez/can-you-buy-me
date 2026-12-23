import { useCallback, useEffect, useRef, useState } from "react";

import type { Country } from "@/lib/market";
import {
  RIVAL_DELAY_MS,
  SETUPS,
  initialBids,
  secondsLeftIn,
  type Bid,
  type Moment,
} from "@/lib/mock/live";

/** Una puja dentro de esta ventana regresa el reloj a este valor. */
export const FINAL_WINDOW_SECONDS = 120;

const PULSE_MS = 750;
const EXTENDED_NOTICE_MS = 4500;

export interface LiveAuction {
  /** De la más reciente a la más antigua; la primera va ganando. */
  bids: Bid[];
  secondsLeft: number;
  /** Acaba de agregarse tiempo por una puja de último momento. */
  extended: boolean;
  /** Acaba de entrar una puja. */
  pulsing: boolean;
  /** Puja por un monto total; se ignora si no alcanza el mínimo. */
  placeBid: (amount: number) => void;
}

/**
 * Subasta simulada en el navegador, sin backend. Cuando existan
 * AuctionService.PlaceBid y la suscripción a NATS, un hook que devuelva el
 * mismo LiveAuction la reemplaza sin tocar los componentes.
 */
export function useMockAuction(
  country: Country,
  moment: Moment,
): LiveAuction {
  const { minRaise, rival } = SETUPS[country];
  const [bids, setBids] = useState(() => initialBids(country, moment));
  const [secondsLeft, setSecondsLeft] = useState(() =>
    secondsLeftIn(country, moment),
  );
  const [extended, setExtended] = useState(false);
  const [pulsing, setPulsing] = useState(false);

  // Copia al día para validar una puja sin esperar al siguiente render.
  const latestBids = useRef(bids);
  const closesAt = useRef<number | null>(null);
  const timers = useRef<Record<string, number>>({});

  // Un temporizador por nombre: volver a programarlo cancela el anterior.
  const schedule = useCallback((name: string, ms: number, run: () => void) => {
    window.clearTimeout(timers.current[name]);
    timers.current[name] = window.setTimeout(run, ms);
  }, []);

  useEffect(() => {
    closesAt.current = Date.now() + secondsLeftIn(country, moment) * 1000;
    const tick = window.setInterval(() => {
      const ms = (closesAt.current ?? 0) - Date.now();
      setSecondsLeft(Math.max(0, Math.ceil(ms / 1000)));
    }, 200);
    const pending = timers.current;
    return () => {
      window.clearInterval(tick);
      Object.values(pending).forEach((id) => window.clearTimeout(id));
    };
  }, [country, moment]);

  /** Registra una puja; devuelve false si ya cerró o el monto no alcanza. */
  const accept = useCallback(
    (bidder: number | null, amount: number): boolean => {
      const msLeft = (closesAt.current ?? 0) - Date.now();
      if (msLeft <= 0) return false;
      if (amount < latestBids.current[0].amount + minRaise) return false;

      latestBids.current = [
        { bidder, amount, placedAt: Date.now() },
        ...latestBids.current,
      ];
      setBids(latestBids.current);
      setPulsing(true);
      schedule("pulse", PULSE_MS, () => setPulsing(false));

      if (msLeft <= FINAL_WINDOW_SECONDS * 1000) {
        closesAt.current = Date.now() + FINAL_WINDOW_SECONDS * 1000;
        setSecondsLeft(FINAL_WINDOW_SECONDS);
        setExtended(true);
        schedule("extended", EXTENDED_NOTICE_MS, () => setExtended(false));
      }
      return true;
    },
    [minRaise, schedule],
  );

  const placeBid = useCallback(
    (amount: number) => {
      if (!accept(null, amount)) return;
      schedule("rival", RIVAL_DELAY_MS, () => {
        accept(rival, latestBids.current[0].amount + minRaise);
      });
    },
    [accept, minRaise, rival, schedule],
  );

  return { bids, secondsLeft, extended, pulsing, placeBid };
}
