import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  leaderOf,
  useAuctionFeed,
  type AuctionProblem,
} from "@/lib/auction-feed";
import { useBidHistory } from "@/lib/bid-history";
import { auctionClient } from "@/lib/grpc";
import { logError, toAppError } from "@/lib/grpc/errors";
import { BidRejection } from "@/lib/grpc/gen/v1/auction_pb";
import type {
  Bid,
  Connection,
  LiveAuction,
  RejectionReason,
} from "@/lib/live-auction";
import { useUserId } from "@/lib/use-session";
import { useTimers } from "@/lib/use-timers";

const PULSE_MS = 750;
const EXTENDED_NOTICE_MS = 4500;
const RESTORED_NOTICE_MS = 3000;
const REJECTION_NOTICE_MS = 8000;

/**
 * Subasta real para el card de puja: el estado compartido de la página
 * (auction-feed.ts), el historial (bid-history.ts), los avisos del card y las pujas de esta persona.
 *
 * `auction` es null mientras no hay precio; `problem` dice por qué, si ya falló.
 */
export function useLiveAuction(auctionId: number): {
  auction: LiveAuction | null;
  problem: AuctionProblem | null;
  /** Lee el precio ya, sin esperar al siguiente intento automático. */
  retry: () => Promise<void>;
} {
  const { data, problem, secondsLeft, stale, refresh } =
    useAuctionFeed(auctionId);
  const history = useBidHistory(auctionId);
  const [connection, setConnection] = useState<Connection>("live");
  const [justBid, setJustBid] = useState(false);
  const [pulsing, setPulsing] = useState(false);
  const [extended, setExtended] = useState(false);
  const [sending, setSending] = useState(false);
  const [rejection, setRejection] = useState<RejectionReason | null>(null);
  const userId = useUserId();
  const schedule = useTimers();
  const busy = useRef(false);

  // Lo que pujó una cuenta no cuenta para la siguiente, ni al cerrar sesión.
  useEffect(() => setJustBid(false), [userId]);

  const state = data?.state;
  const previousState = useRef(state);
  useEffect(() => {
    const previous = previousState.current;
    previousState.current = state;
    if (!state) return;
    if (leaderOf(state, userId) === "me") setJustBid(true);
    if (!previous || state.highestBid <= previous.highestBid) return;

    setPulsing(true);
    schedule("pulse", PULSE_MS, () => setPulsing(false));
    if (state.status === "open" && state.closesAt > previous.closesAt) {
      setExtended(true);
      schedule("extended", EXTENDED_NOTICE_MS, () => setExtended(false));
    }
  }, [state, userId, schedule]);

  const wasStale = useRef(stale);
  useEffect(() => {
    if (stale === wasStale.current) return;
    wasStale.current = stale;
    setConnection(stale ? "reconnecting" : "restored");
    schedule("restored", RESTORED_NOTICE_MS, () => {
      if (!wasStale.current) setConnection("live");
    });
  }, [stale, schedule]);

  const placeBid = useCallback(
    async (amount: number) => {
      if (busy.current) return;
      busy.current = true;
      setSending(true);
      setRejection(null);

      let reason: RejectionReason | null = null;
      try {
        const response = await auctionClient.placeBid({
          auctionId,
          bidAmount: amount,
        });
        if (response.success) setJustBid(true);
        else if (response.rejection === BidRejection.NOT_OPEN)
          reason = "closed";
        else reason = "outpaced";
      } catch (error) {
        logError("PlaceBid", error);
        const { kind } = toAppError(error);
        // Con "session" y "removed" la sesión ya se borró (interceptors/auth.ts):
        // al siguiente intento, el card lleva a entrar.
        reason = kind === "session" || kind === "removed" ? kind : "failed";
      }
      // La respuesta no dice quién va ganando; GetAuction sí.
      await refresh();

      setRejection(reason);
      schedule("rejection", REJECTION_NOTICE_MS, () => setRejection(null));
      setSending(false);
      busy.current = false;
    },
    [auctionId, refresh, schedule],
  );

  const bids = useMemo<Bid[]>(
    () =>
      history.map((bid) =>
        bid.bidder.id === userId ? { ...bid, bidder: null } : bid,
      ),
    [history, userId],
  );
  // Al recargar, el historial recuerda que ya habías pujado.
  const hasBid = justBid || bids.some((bid) => bid.bidder === null);

  if (!data) return { auction: null, problem, retry: refresh };

  const { state: current, terms } = data;
  const leader = leaderOf(current, userId);
  return {
    problem,
    retry: refresh,
    auction: {
      status: current.status,
      price: current.highestBid || terms.basePrice,
      leader,
      standing: leader === "me" ? "winning" : hasBid ? "outbid" : "neutral",
      minRaise: terms.minRaise,
      opensAt: terms.scheduledAt ? new Date(terms.scheduledAt) : null,
      closesAt: current.closesAt ? new Date(current.closesAt) : null,
      secondsLeft,
      extended,
      pulsing,
      connection,
      sending,
      rejection,
      bids,
      placeBid: (amount) => void placeBid(amount),
    },
  };
}
