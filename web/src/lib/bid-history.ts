import { Code, ConnectError } from "@connectrpc/connect";
import { useEffect, useState } from "react";

import {
  TIMEOUT_MS,
  onAuctionState,
  type AuctionState,
} from "@/lib/auction-feed";
import type { Bidder } from "@/lib/bidder";
import { auctionClient } from "@/lib/grpc";

const RETRY_MS = 5000;
/** La subasta todavía no está en la base. */
const MISSING_RETRY_MS = 30_000;
/** Reparte las consultas: si se pierde un aviso, se le pierde a muchos a la vez. */
const RELOAD_JITTER_MS = 3000;

export interface PlacedBid {
  bidder: Bidder;
  amount: number;
  /** Ya en la hora de este teléfono, en ms desde epoch. */
  placedAt: number;
}

/**
 * Pujas de una subasta, de la más reciente a la primera. La lista se pide una
 * vez; después cada estado que llega trae la puja nueva. Si falta alguna, se
 * vuelve a pedir. Dentro de una subasta no hay dos pujas con el mismo monto.
 */
class BidLog {
  private bids: PlacedBid[] = [];
  private state: AuctionState | null = null;
  private loaded = false;
  private loading = false;
  private stopped = false;
  private timer = 0;
  private frame = 0;
  private readonly unsubscribe: () => void;

  constructor(
    private readonly auctionId: number,
    private readonly show: (bids: PlacedBid[]) => void,
  ) {
    this.unsubscribe = onAuctionState(auctionId, (state) =>
      this.receive(state),
    );
    void this.load();
  }

  stop() {
    this.stopped = true;
    this.unsubscribe();
    window.clearTimeout(this.timer);
    cancelAnimationFrame(this.frame);
  }

  private receive(next: AuctionState) {
    const previous = this.state;
    this.state = next;
    const top = this.bids[0]?.amount ?? 0;
    if (next.highestBid > top) {
      this.bids = [
        {
          bidder: { id: next.highestBidderId, alias: next.highestBidderAlias },
          amount: next.highestBid,
          placedAt: Date.now(),
        },
        ...this.bids,
      ];
      this.render();
    }
    if (!this.loaded) return;
    const missed = previous !== null && next.version > previous.version + 1;
    // Alguien bajó el precio a mano en la base.
    const corrected =
      previous !== null && next.highestBid < previous.highestBid;
    if (missed || corrected) {
      this.loadIn(Math.random() * RELOAD_JITTER_MS);
    }
  }

  private loadIn(ms: number) {
    if (this.timer || this.stopped) return;
    this.timer = window.setTimeout(() => {
      this.timer = 0;
      void this.load();
    }, ms);
  }

  private async load() {
    if (this.loading) {
      this.loadIn(RETRY_MS);
      return;
    }
    this.loading = true;
    try {
      const response = await auctionClient.listBids(
        { auctionId: this.auctionId },
        { timeoutMs: TIMEOUT_MS },
      );
      if (this.stopped) return;
      const clockOffset = Date.now() - Number(response.serverNowUnixMs);
      const stored = response.bids.map((bid) => ({
        bidder: { id: bid.bidderId, alias: bid.bidderAlias },
        amount: bid.amount,
        placedAt: Number(bid.placedAtUnixMs) + clockOffset,
      }));
      // Lo que llegó en vivo mientras la respuesta venía en camino.
      const top = stored[0]?.amount ?? 0;
      const ahead = this.state
        ? this.state.version - Number(response.version)
        : 0;
      const newer =
        ahead > 0 ? this.bids.filter((bid) => bid.amount > top) : [];
      if (ahead > newer.length) this.loadIn(Math.random() * RELOAD_JITTER_MS);
      this.bids = [...newer, ...stored];
      this.loaded = true;
      this.render();
    } catch (error) {
      console.warn("ListBids:", error);
      const missing = ConnectError.from(error).code === Code.NotFound;
      this.loadIn(missing ? MISSING_RETRY_MS : RETRY_MS);
    } finally {
      this.loading = false;
    }
  }

  /** Como máximo una vez por cuadro, y nunca una lista a medias. */
  private render() {
    if (!this.loaded || this.stopped) return;
    this.frame ||= requestAnimationFrame(() => {
      this.frame = 0;
      this.show(this.bids);
    });
  }
}

/** Vacío mientras no se ha podido leer. */
export function useBidHistory(auctionId: number): PlacedBid[] {
  const [bids, setBids] = useState<PlacedBid[]>([]);
  useEffect(() => {
    const log = new BidLog(auctionId, setBids);
    return () => log.stop();
  }, [auctionId]);
  return bids;
}
