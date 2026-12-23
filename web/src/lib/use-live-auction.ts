import { Code, ConnectError } from "@connectrpc/connect";
import { useCallback, useEffect, useRef, useState } from "react";

import { TIMEOUT_MS, leaderOf, useAuctionFeed } from "@/lib/auction-feed";
import { clearSession, getUserId } from "@/lib/auth";
import { auctionClient } from "@/lib/grpc";
import { BidRejection } from "@/lib/grpc/gen/v1/auction_pb";
import type {
  Connection,
  LiveAuction,
  RejectionReason,
} from "@/lib/live-auction";
import { useTimers } from "@/lib/use-timers";

const PULSE_MS = 750;
const EXTENDED_NOTICE_MS = 4500;
const RESTORED_NOTICE_MS = 3000;
const REJECTION_NOTICE_MS = 8000;

/**
 * Subasta real para el card de puja: el estado compartido de la página
 * (auction-feed.ts) más los avisos del card y las pujas de esta persona.
 *
 * `auction` es null mientras no hay precio; `failed` dice si además falló.
 */
export function useLiveAuction(auctionId: number): {
  auction: LiveAuction | null;
  failed: boolean;
} {
  const { data, problem, secondsLeft, stale, refresh } =
    useAuctionFeed(auctionId);
  const [connection, setConnection] = useState<Connection>("live");
  const [hasBid, setHasBid] = useState(false);
  const [pulsing, setPulsing] = useState(false);
  const [extended, setExtended] = useState(false);
  const [sending, setSending] = useState(false);
  const [rejection, setRejection] = useState<RejectionReason | null>(null);
  const [userId] = useState(getUserId);
  const schedule = useTimers();
  const busy = useRef(false);

  const state = data?.state;
  const previousState = useRef(state);
  useEffect(() => {
    const previous = previousState.current;
    previousState.current = state;
    if (!state) return;
    if (leaderOf(state, userId) === "me") setHasBid(true);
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
        const response = await auctionClient.placeBid(
          { auctionId, bidAmount: amount },
          { timeoutMs: TIMEOUT_MS },
        );
        if (response.success) setHasBid(true);
        else if (response.rejection === BidRejection.NOT_OPEN) reason = "closed";
        else reason = "outpaced";
      } catch (error) {
        console.warn("PlaceBid:", error);
        if (ConnectError.from(error).code === Code.Unauthenticated) {
          // Al siguiente intento, el card lleva a entrar.
          clearSession();
          reason = "session";
        } else {
          reason = "failed";
        }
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

  const failed = problem !== null;
  if (!data) return { auction: null, failed };

  const { state: current, terms } = data;
  const leader = leaderOf(current, userId);
  return {
    failed,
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
      // El contrato todavía no incluye el historial.
      bids: [],
      placeBid: (amount) => void placeBid(amount),
    },
  };
}
