import type { Bidder } from "@/lib/bidder";

/** Una subasta en vivo tal como la muestra el card, real o simulada. */

/** Una puja dentro de esta ventana regresa el reloj a este valor. */
export const FINAL_WINDOW_SECONDS = 120;

export interface Bid {
  /** `null` si la puja es tuya. */
  bidder: Bidder | null;
  amount: number;
  /** Momento de la puja, en ms desde epoch. */
  placedAt: number;
}

export type Standing = "neutral" | "winning" | "outbid";

export type Connection = "live" | "reconnecting" | "restored";

/** Por qué no entró una puja que en pantalla parecía válida. */
export type RejectionReason =
  "outpaced" | "closed" | "session" | "removed" | "failed";

export interface LiveAuction {
  status: "upcoming" | "open" | "closed";
  /** La puja más alta o, si no hay ninguna, el precio de salida. */
  price: number;
  /** Quién va ganando; `null` si nadie ha pujado. */
  leader: Bidder | "me" | null;
  standing: Standing;
  /** Lo mínimo que debe subir cada puja. */
  minRaise: number;
  /** Cuándo está programada la apertura. */
  opensAt: Date | null;
  /** `null` si todavía no se abre. */
  closesAt: Date | null;
  secondsLeft: number;
  /** Acaba de agregarse tiempo por una puja de último momento. */
  extended: boolean;
  /** Acaba de entrar una puja. */
  pulsing: boolean;
  connection: Connection;
  /** Hay una puja tuya esperando respuesta. */
  sending: boolean;
  rejection: RejectionReason | null;
  /** De la más reciente a la más antigua. Vacío: no hay pujas o no se han podido leer. */
  bids: Bid[];
  /** Puja por un monto total. */
  placeBid: (amount: number) => void;
}
