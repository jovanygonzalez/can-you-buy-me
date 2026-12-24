import { useCallback, useEffect, useRef, useState } from "react";

import type { Bidder } from "@/lib/bidder";
import { FINAL_WINDOW_SECONDS, type LiveAuction } from "@/lib/live-auction";
import type { Country } from "@/lib/market";
import {
  RIVAL_DELAY_MS,
  SETUPS,
  initialBids,
  mockBidder,
  secondsLeftIn,
  type Moment,
} from "@/lib/mock/live";
import { useTimers } from "@/lib/use-timers";

const PULSE_MS = 750;
const EXTENDED_NOTICE_MS = 4500;

/**
 * Subasta simulada, sin backend: sirve para revisar el card en cada momento con
 * `?momento=`, solo en desarrollo. La real es lib/use-live-auction.ts.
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
  const schedule = useTimers();

  useEffect(() => {
    closesAt.current = Date.now() + secondsLeftIn(country, moment) * 1000;
    const tick = window.setInterval(() => {
      const ms = (closesAt.current ?? 0) - Date.now();
      setSecondsLeft(Math.max(0, Math.ceil(ms / 1000)));
    }, 200);
    return () => window.clearInterval(tick);
  }, [country, moment]);

  /** Registra una puja; devuelve false si ya cerró o el monto no alcanza. */
  const accept = useCallback(
    (bidder: Bidder | null, amount: number): boolean => {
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
        accept(mockBidder(rival), latestBids.current[0].amount + minRaise);
      });
    },
    [accept, minRaise, rival, schedule],
  );

  const leader = bids[0].bidder ?? "me";
  const hasBid = bids.some((bid) => bid.bidder === null);
  return {
    status: secondsLeft > 0 ? "open" : "closed",
    price: bids[0].amount,
    leader,
    standing: leader === "me" ? "winning" : hasBid ? "outbid" : "neutral",
    minRaise,
    opensAt: null,
    closesAt: new Date(closesAt.current ?? Date.now() + secondsLeft * 1000),
    secondsLeft,
    extended,
    pulsing,
    connection: "live",
    sending: false,
    rejection: null,
    bids,
    placeBid,
  };
}
