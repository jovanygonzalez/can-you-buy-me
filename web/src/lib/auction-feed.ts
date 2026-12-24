import { useSyncExternalStore } from "react";

import type { Bidder } from "@/lib/bidder";
import { auctionClient } from "@/lib/grpc";
import { logError, toAppError } from "@/lib/grpc/errors";
import { subscribeToAuction } from "@/lib/nats";

const TICK_MS = 200;
/** El backend repite el estado cada 5 s; con más silencio se le pregunta. */
const SILENCE_MS = 7000;
/** Reparte las consultas para que no lleguen todas juntas si NATS se cae. */
const SILENCE_JITTER_MS = 3000;
/** Antes de abrir no hay repeticiones: basta con preguntar de vez en cuando. */
const UPCOMING_REFRESH_MS = 30_000;
const RETRY_MS = 5000;
/** Sin noticias por ninguna vía, el precio en pantalla ya no es de fiar. */
const STALE_MS = 15_000;

/** Lo que cambia con cada `version`. */
export interface AuctionState {
  status: "upcoming" | "open" | "closed";
  /** 0 = sin pujas. */
  highestBid: number;
  /** 0 = sin pujas. Al cerrar, quien ganó. */
  highestBidderId: number;
  /** "" = puja con su número. */
  highestBidderAlias: string;
  /** Milisegundos desde epoch; 0 = todavía no se abre. */
  closesAt: number;
  version: number;
}

/** Lo que solo viene en GetAuction y no cambia durante la subasta. */
interface AuctionTerms {
  basePrice: number;
  minRaise: number;
  /** Milisegundos desde epoch; 0 = sin fecha. */
  scheduledAt: number;
}

/**
 * Por qué no se pudo leer: no existe en la base, falló la conexión de la
 * persona o falló algo nuestro.
 */
export type AuctionProblem = "missing" | "connection" | "server";

function problemOf(error: unknown): AuctionProblem {
  const { kind } = toAppError(error);
  if (kind === "notFound") return "missing";
  return kind === "offline" || kind === "timeout" ? "connection" : "server";
}

export interface AuctionView {
  /** null mientras no se ha podido leer. */
  data: { state: AuctionState; terms: AuctionTerms } | null;
  /** Por qué falló la última lectura. */
  problem: AuctionProblem | null;
  /** Para que cierre o, si no se ha abierto, para la apertura programada. */
  secondsLeft: number;
  /** Lleva demasiado tiempo sin noticias. */
  stale: boolean;
}

function statusOf(status: string, closesAt: number): AuctionState["status"] {
  if (status === "closed") return "closed";
  return status === "active" && closesAt > 0 ? "open" : "upcoming";
}

/**
 * Estado de una subasta: el inicial sale de GetAuction y los cambios llegan por
 * NATS. Postgres decide; aquí solo se guarda el estado con mayor `version`.
 * Todas las islas de la página comparten el mismo.
 */
class AuctionFeed {
  private view: AuctionView = {
    data: null,
    problem: null,
    secondsLeft: 0,
    stale: false,
  };
  private listeners = new Set<() => void>();
  private stateListeners = new Set<(state: AuctionState) => void>();
  private stop: (() => void) | null = null;

  // Lo último que se sabe; pasa a `view` como máximo una vez por cuadro.
  private state: AuctionState | null = null;
  private terms: AuctionTerms | null = null;
  private problem: AuctionView["problem"] = null;
  /** Hora del servidor menos performance.now(): no depende del reloj del teléfono. */
  private clockOffset = -Infinity;
  private heardAt = 0;
  private refreshAt = Infinity;
  private frame = 0;

  constructor(private readonly auctionId: number) {}

  readonly getView = () => this.view;

  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    this.stop ??= this.start();
    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size > 0) return;
      this.stop?.();
      this.stop = null;
    };
  };

  /** Avisa de cada estado, sin juntar los que llegan en un mismo cuadro. */
  onState(listener: (state: AuctionState) => void): () => void {
    this.stateListeners.add(listener);
    if (this.state) listener(this.state);
    return () => this.stateListeners.delete(listener);
  }

  readonly refresh = async () => {
    this.refreshAt = performance.now() + RETRY_MS;
    try {
      const auction = await auctionClient.getAuction({
        auctionId: this.auctionId,
      });
      this.terms ??= {
        basePrice: auction.basePrice,
        minRaise: auction.minRaise,
        scheduledAt: Number(auction.scheduledAtUnix) * 1000,
      };
      const closesAt = Number(auction.closesAtUnixMs);
      this.problem = null;
      this.receive(
        {
          status: statusOf(auction.status, closesAt),
          highestBid: auction.currentHighestBid,
          highestBidderId: auction.highestBidderId,
          highestBidderAlias: auction.highestBidderAlias,
          closesAt,
          version: Number(auction.version),
        },
        Number(auction.serverNowUnixMs),
      );
    } catch (error) {
      logError("GetAuction", error);
      this.problem = problemOf(error);
      if (this.problem === "missing") {
        this.refreshAt = performance.now() + UPCOMING_REFRESH_MS;
      }
      this.show();
    }
  };

  private start(): () => void {
    // Primero escuchar y luego leer: al revés se perderían las pujas de en medio.
    const unsubscribe = subscribeToAuction(this.auctionId, (event) =>
      this.receive(
        {
          status: statusOf(event.status, event.closes_at),
          highestBid: event.highest_bid,
          highestBidderId: event.highest_bidder_id,
          highestBidderAlias: event.highest_bidder_alias,
          closesAt: event.closes_at,
          version: event.version,
        },
        event.server_now,
      ),
    );
    void this.refresh();

    const tick = window.setInterval(() => {
      if (performance.now() >= this.refreshAt) void this.refresh();
      this.show();
    }, TICK_MS);

    // Con el teléfono bloqueado no corre nada: al volver, pedir el estado ya.
    const onVisible = () => {
      if (document.visibilityState === "visible") void this.refresh();
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      unsubscribe();
      window.clearInterval(tick);
      document.removeEventListener("visibilitychange", onVisible);
      cancelAnimationFrame(this.frame);
      this.frame = 0;
    };
  }

  private receive(next: AuctionState, serverNow: number) {
    const now = performance.now();
    // Cada mensaje llega tarde por lo que tardó la red: el mayor es el más exacto.
    this.clockOffset = Math.max(this.clockOffset, serverNow - now);
    this.heardAt = now;
    if (this.state && next.version < this.state.version) return;
    this.state = next;
    this.stateListeners.forEach((listener) => listener(next));
    this.refreshAt = {
      closed: Infinity,
      open: now + SILENCE_MS + Math.random() * SILENCE_JITTER_MS,
      upcoming: now + UPCOMING_REFRESH_MS,
    }[next.status];
    this.frame ||= requestAnimationFrame(() => {
      this.frame = 0;
      this.show();
    });
  }

  /** Publica una vista nueva solo si algo visible cambió. */
  private show() {
    const { state, terms, view } = this;
    const now = performance.now();
    let { data } = view;
    if (state && terms && (data?.state !== state || data.terms !== terms)) {
      data = { state, terms };
    }
    const target = data ? data.state.closesAt || data.terms.scheduledAt : 0;
    const secondsLeft = target
      ? Math.max(0, Math.ceil((target - now - this.clockOffset) / 1000))
      : 0;
    const stale =
      data?.state.status === "open" && now - this.heardAt > STALE_MS;

    if (
      data === view.data &&
      this.problem === view.problem &&
      secondsLeft === view.secondsLeft &&
      stale === view.stale
    ) {
      return;
    }
    this.view = { data, problem: this.problem, secondsLeft, stale };
    this.listeners.forEach((listener) => listener());
  }
}

const feeds = new Map<number, AuctionFeed>();

function feedOf(auctionId: number): AuctionFeed {
  let feed = feeds.get(auctionId);
  if (!feed) {
    feed = new AuctionFeed(auctionId);
    feeds.set(auctionId, feed);
  }
  return feed;
}

/** Solo en el navegador: el precio y el estado nunca van en el HTML. */
export function useAuctionFeed(
  auctionId: number,
): AuctionView & { refresh: () => Promise<void> } {
  const feed = feedOf(auctionId);
  const view = useSyncExternalStore(feed.subscribe, feed.getView);
  return { ...view, refresh: feed.refresh };
}

/**
 * Cada cambio de estado de una subasta. No la mantiene conectada: eso lo hace
 * useAuctionFeed.
 */
export function onAuctionState(
  auctionId: number,
  listener: (state: AuctionState) => void,
): () => void {
  return feedOf(auctionId).onState(listener);
}

/** Quién va ganando; "me" si eres tú y `null` si nadie ha pujado. */
export function leaderOf(
  { highestBidderId, highestBidderAlias }: AuctionState,
  userId: number | null,
): Bidder | "me" | null {
  if (highestBidderId === 0) return null;
  return highestBidderId === userId
    ? "me"
    : { id: highestBidderId, alias: highestBidderAlias };
}
