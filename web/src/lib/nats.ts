import type { NatsConnection, Subscription } from "@nats-io/nats-core";

/**
 * Avisos en vivo. El navegador entra sin credenciales y solo puede escuchar;
 * los permisos están en api/containers/nats-server.conf.
 */
const url =
  (import.meta.env.PUBLIC_NATS_WS_URL as string | undefined) ??
  "ws://localhost:8443";

/** Mensaje de auction.<id>.state: StateEvent en api/internal/messaging/nats.go. */
export interface StateEvent {
  auction_id: number;
  status: string;
  /** 0 = sin pujas. */
  highest_bid: number;
  /** 0 = sin pujas. Al cerrar, quien ganó. */
  highest_bidder_id: number;
  /** "" = puja con su número. */
  highest_bidder_alias: string;
  min_next_bid: number;
  currency: string;
  /** Milisegundos desde epoch, igual que server_now. */
  closes_at: number;
  server_now: number;
  version: number;
}

/** Una sola conexión por página, aunque escuche varias subastas. */
let connection: Promise<NatsConnection> | null = null;
let listeners = 0;

async function connect(): Promise<NatsConnection> {
  // Aparte, para que el precio inicial no espere a que baje el cliente.
  const { wsconnect } = await import("@nats-io/nats-core");
  return wsconnect({
    servers: url,
    waitOnFirstConnect: true,
    maxReconnectAttempts: -1,
    reconnectTimeWait: 2000,
    pingInterval: 20_000,
  });
}

/**
 * Escucha una subasta hasta que se llame a la función que devuelve. Se
 * reconecta sola y sin avisar: quien la usa detecta el silencio, porque el
 * backend repite el estado cada 5 segundos.
 */
export function subscribeToAuction(
  auctionId: number,
  onState: (event: StateEvent) => void,
): () => void {
  let subscription: Subscription | undefined;
  let stopped = false;
  listeners++;
  const shared = (connection ??= connect());

  shared
    .then((nats) => {
      if (stopped) return;
      subscription = nats.subscribe(`auction.${auctionId}.state`, {
        callback: (error, message) => {
          if (error) console.warn("NATS:", error);
          else onState(message.json<StateEvent>());
        },
      });
    })
    .catch((error: unknown) => {
      console.warn("NATS:", error);
      if (connection === shared) connection = null;
    });

  return () => {
    stopped = true;
    listeners--;
    if (listeners > 0) {
      subscription?.unsubscribe();
      return;
    }
    if (connection === shared) connection = null;
    shared.then((nats) => nats.close()).catch(() => {});
  };
}
