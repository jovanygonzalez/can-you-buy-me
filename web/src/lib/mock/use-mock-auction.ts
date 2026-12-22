import { useCallback, useEffect, useRef, useState } from "react";

import {
  RIVAL,
  SECONDS_LEFT,
  initialBids,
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
  placeBid: (raise: number) => void;
}

/**
 * Subasta simulada en el navegador, sin backend. Cuando existan
 * AuctionService.PlaceBid y la suscripción a NATS, un hook que devuelva el
 * mismo LiveAuction la reemplaza sin tocar los componentes.
 */
export function useMockAuction(moment: Moment): LiveAuction {
  const [bids, setBids] = useState(() => initialBids(moment));
  const [secondsLeft, setSecondsLeft] = useState(SECONDS_LEFT[moment]);
  const [extended, setExtended] = useState(false);
  const [pulsing, setPulsing] = useState(false);

  const closesAt = useRef<number | null>(null);
  const timers = useRef<Record<string, number>>({});

  // Un temporizador por nombre: volver a programarlo cancela el anterior.
  const schedule = useCallback((name: string, ms: number, run: () => void) => {
    window.clearTimeout(timers.current[name]);
    timers.current[name] = window.setTimeout(run, ms);
  }, []);

  useEffect(() => {
    closesAt.current = Date.now() + SECONDS_LEFT[moment] * 1000;
    const tick = window.setInterval(() => {
      const ms = (closesAt.current ?? 0) - Date.now();
      setSecondsLeft(Math.max(0, Math.ceil(ms / 1000)));
    }, 200);
    const pending = timers.current;
    return () => {
      window.clearInterval(tick);
      Object.values(pending).forEach((id) => window.clearTimeout(id));
    };
  }, [moment]);

  /** Registra una puja; devuelve false si la subasta ya cerró. */
  const accept = useCallback(
    (bidder: number | null, raise: number): boolean => {
      const msLeft = (closesAt.current ?? 0) - Date.now();
      if (msLeft <= 0) return false;

      setBids((prev) => [{ bidder, amount: prev[0].amount + raise }, ...prev]);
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
    [schedule],
  );

  const placeBid = useCallback(
    (raise: number) => {
      if (!accept(null, raise)) return;
      schedule("rival", RIVAL.delayMs, () => {
        accept(RIVAL.bidder, RIVAL.raise);
      });
    },
    [accept, schedule],
  );

  return { bids, secondsLeft, extended, pulsing, placeBid };
}
