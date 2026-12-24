/**
 * Backend y NATS simulados, solo para pruebas. Se usa así, para que ningún
 * módulo toque la red:
 *
 *   vi.mock("@/lib/grpc", () => import("@/lib/testing/fake-backend"));
 *   vi.mock("@/lib/nats", () => import("@/lib/testing/fake-backend"));
 */
import { create } from "@bufbuild/protobuf";

import {
  AuctionSchema,
  BidRejection,
  ListBidsResponseSchema,
  PlaceBidResponseSchema,
} from "@/lib/grpc/gen/v1/auction_pb";
import type { StateEvent } from "@/lib/nats";

/** Hora del servidor cuando performance.now() es 0. */
const SERVER_EPOCH = Date.UTC(2026, 11, 24, 2, 0, 0);
export const serverNow = () => SERVER_EPOCH + performance.now();

interface StoredBid {
  bidderId: number;
  alias: string;
  amount: number;
  placedAt: number;
}

/** Una subasta como la tiene Postgres. */
export class FakeAuction {
  status = "active";
  basePrice = 1000;
  minRaise = 100;
  version = 1;
  closesAt = serverNow() + 600_000;
  scheduledAt = 0;
  bids: StoredBid[] = [];

  constructor(readonly id: number) {}

  /** Guarda una puja sin avisar por NATS, como si el aviso se perdiera. */
  store(amount: number, bidderId = 52, alias = "") {
    this.bids.unshift({ amount, bidderId, alias, placedAt: serverNow() });
    this.version++;
    this.closesAt = Math.max(this.closesAt, serverNow() + 120_000);
  }

  /** Puja de otra persona, con su aviso. */
  bid(amount: number, bidderId = 52, alias = "") {
    this.store(amount, bidderId, alias);
    this.broadcast();
  }

  close() {
    this.status = "closed";
    this.version++;
    this.broadcast();
  }

  event(): StateEvent {
    const top = this.bids[0];
    return {
      auction_id: this.id,
      status: this.status,
      highest_bid: top?.amount ?? 0,
      highest_bidder_id: top?.bidderId ?? 0,
      highest_bidder_alias: top?.alias ?? "",
      min_next_bid: top ? top.amount + this.minRaise : this.basePrice,
      currency: "MXN",
      closes_at: this.closesAt,
      server_now: serverNow(),
      version: this.version,
    };
  }

  broadcast(event = this.event()) {
    listeners.get(this.id)?.forEach((listener) => listener(event));
  }
}

const auctions = new Map<number, FakeAuction>();
const listeners = new Map<number, Set<(event: StateEvent) => void>>();
let lastId = 0;

/** Siempre con un id nuevo: auction-feed.ts guarda una entrada por subasta. */
export function newAuction(): FakeAuction {
  const auction = new FakeAuction(++lastId);
  auctions.set(auction.id, auction);
  return auction;
}

/** Quién puja en placeBid; el backend de verdad lo lee del token. */
export const account = { id: 7 };

function find(id: number): FakeAuction {
  const auction = auctions.get(id);
  if (!auction) throw new Error(`No existe la subasta ${id}`);
  return auction;
}

// Lo que ven los módulos en lugar de "@/lib/nats" y "@/lib/grpc".

export function subscribeToAuction(
  auctionId: number,
  onState: (event: StateEvent) => void,
): () => void {
  const group = listeners.get(auctionId) ?? new Set();
  listeners.set(auctionId, group.add(onState));
  return () => group.delete(onState);
}

export const auctionClient = {
  async getAuction({ auctionId }: { auctionId: number }) {
    const auction = find(auctionId);
    const event = auction.event();
    return create(AuctionSchema, {
      id: auction.id,
      status: event.status,
      basePrice: auction.basePrice,
      minRaise: auction.minRaise,
      currentHighestBid: event.highest_bid,
      highestBidderId: event.highest_bidder_id,
      highestBidderAlias: event.highest_bidder_alias,
      scheduledAtUnix: BigInt(Math.round(auction.scheduledAt / 1000)),
      closesAtUnixMs: BigInt(Math.round(event.closes_at)),
      serverNowUnixMs: BigInt(Math.round(event.server_now)),
      version: BigInt(event.version),
    });
  },

  async listBids({ auctionId }: { auctionId: number }) {
    const auction = find(auctionId);
    return create(ListBidsResponseSchema, {
      version: BigInt(auction.version),
      serverNowUnixMs: BigInt(Math.round(serverNow())),
      bids: auction.bids.map((bid, index) => ({
        id: BigInt(auction.bids.length - index),
        bidderId: bid.bidderId,
        bidderAlias: bid.alias,
        amount: bid.amount,
        placedAtUnixMs: BigInt(Math.round(bid.placedAt)),
      })),
    });
  },

  async placeBid({
    auctionId,
    bidAmount,
  }: {
    auctionId: number;
    bidAmount: number;
  }) {
    const auction = find(auctionId);
    if (auction.status !== "active") {
      return create(PlaceBidResponseSchema, {
        rejection: BidRejection.NOT_OPEN,
      });
    }
    if (bidAmount < auction.event().min_next_bid) {
      return create(PlaceBidResponseSchema, {
        rejection: BidRejection.TOO_LOW,
      });
    }
    auction.bid(bidAmount, account.id);
    return create(PlaceBidResponseSchema, { success: true });
  },
};
