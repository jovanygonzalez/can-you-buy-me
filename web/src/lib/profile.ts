/**
 * Perfil público de un postor: lo da ProfileService. Las listas son de subastas
 * cerradas; la que está en vivo se lee aparte (use-current-auction.ts).
 */
import { useCallback, useEffect, useState } from "react";

import type { Bidder } from "@/lib/bidder";
import { profileClient } from "@/lib/grpc";
import { logError, toAppError, type FailureKind } from "@/lib/grpc/errors";
import type {
  Bidder as BidderMessage,
  Profile as ProfileMessage,
} from "@/lib/grpc/gen/v1/profile_pb";
import { defaultCountry } from "@/lib/market";
import { useUserId } from "@/lib/use-session";

/** Una pieza ganada. */
export interface Win {
  pieceId: number;
  amount: number;
  closedAt: Date;
  /** Cuánto más ofreció que el segundo lugar; sin valor si nadie más pujó. */
  margin?: number;
}

/** Una pieza por la que pujó y ganó alguien más. */
export interface LostBid {
  pieceId: number;
  closedAt: Date;
  lastBid: number;
  finalPrice: number;
  winner: Bidder;
}

/** Una pieza por la que pujaron los dos y ganó uno de ustedes. */
export interface Crossing {
  pieceId: number;
  closedAt: Date;
  yourBid: number;
  theirBid: number;
}

interface Ratio {
  count: number;
  total: number;
}

/** Cada uno falta si no hay datos suficientes para afirmarlo. */
export interface Habits {
  /** Piezas ganadas con una puja en los últimos dos minutos. */
  lateWins?: Ratio;
  /** Pujas por el monto mínimo. */
  minimumRaises?: Ratio;
  /** Mediana de lo que tarda en volver a pujar. */
  quickReplySeconds?: number;
}

/**
 * "onlyYou": es privado y es tuyo. "hidden": es privado y no es tuyo; de lo demás
 * solo vale `bidder`, porque el backend no manda el resto.
 */
export type ProfileVisibility = "public" | "onlyYou" | "hidden";

export interface Profile {
  bidder: Bidder;
  visibility: ProfileVisibility;
  joinedAt: Date;
  /**
   * null si nunca ha pujado. Con valor y las listas vacías, solo ha pujado en la
   * subasta en vivo.
   */
  firstBidAt: Date | null;
  /** De la más reciente a la más antigua, igual que las demás listas. */
  wins: Win[];
  lostBids: LostBid[];
  habits: Habits;
}

/** Lo que ha ganado alguien, en resumen. */
export interface Collection {
  bidder: Bidder;
  /** Las más recientes. */
  pieceIds: number[];
  /** Todas las que ha ganado. */
  total: number;
}

export type ProfileState =
  | { status: "loading" }
  | { status: "missing" }
  | { status: "failed"; kind: FailureKind }
  | { status: "ready"; profile: Profile };

/** Las que caben en una fila. */
const COLLECTIONS = 3;
const MAX_ID = 2 ** 31 - 1;

const countryCode = defaultCountry;

const toDate = (ms: bigint) => new Date(Number(ms));
const toBidder = (message?: BidderMessage): Bidder => ({
  id: message?.id ?? 0,
  alias: message?.alias ?? "",
});

function toVisibility(message: ProfileMessage): ProfileVisibility {
  if (!message.isPrivate) return "public";
  // Decide el backend y no el id de la sesión: pudo no aceptar el token.
  return message.joinedAtUnixMs ? "onlyYou" : "hidden";
}

export function toProfile(message: ProfileMessage): Profile {
  const { habits, firstBidAtUnixMs } = message;
  return {
    bidder: toBidder(message.bidder),
    visibility: toVisibility(message),
    joinedAt: toDate(message.joinedAtUnixMs),
    firstBidAt: firstBidAtUnixMs ? toDate(firstBidAtUnixMs) : null,
    wins: message.wins.map(({ auctionId, amount, closedAtUnixMs, margin }) => ({
      pieceId: auctionId,
      amount,
      closedAt: toDate(closedAtUnixMs),
      margin,
    })),
    lostBids: message.lostBids.map((bid) => ({
      pieceId: bid.auctionId,
      closedAt: toDate(bid.closedAtUnixMs),
      lastBid: bid.lastBid,
      finalPrice: bid.finalPrice,
      winner: toBidder(bid.winner),
    })),
    habits: {
      lateWins: habits?.lateWins,
      minimumRaises: habits?.minimumRaises,
      quickReplySeconds: habits?.quickReplies?.medianSeconds,
    },
  };
}

/** El postor de `?id=`; null si falta o no es un número de postor. */
export function readBidderId(): number | null {
  const id = Number(new URLSearchParams(window.location.search).get("id"));
  return Number.isInteger(id) && id > 0 && id <= MAX_ID ? id : null;
}

/** `reload` vuelve a leer sin quitar lo que ya se ve. */
export function useProfile(id: number | null): {
  state: ProfileState;
  reload: () => void;
} {
  const [state, setState] = useState<ProfileState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const userId = useUserId();
  const isYours = id !== null && id === userId;

  // Al cerrar sesión, tu perfil privado no debe quedarse en pantalla.
  useEffect(() => setState({ status: "loading" }), [id, isYours]);

  useEffect(() => {
    if (id === null) {
      setState({ status: "missing" });
      return;
    }
    let current = true;
    profileClient.getProfile({ bidderId: id, countryCode }).then(
      (message) => {
        if (current) setState({ status: "ready", profile: toProfile(message) });
      },
      (error: unknown) => {
        if (!current) return;
        const { kind } = toAppError(error);
        if (kind === "notFound") {
          setState({ status: "missing" });
          return;
        }
        logError("GetProfile", error);
        setState((before) =>
          before.status === "ready" ? before : { status: "failed", kind },
        );
      },
    );
    return () => {
      current = false;
    };
  }, [id, isYours, attempt]);

  const reload = useCallback(() => {
    setState((before) =>
      before.status === "ready" ? before : { status: "loading" },
    );
    setAttempt((count) => count + 1);
  }, []);

  return { state, reload };
}

/**
 * Las piezas por las que pujaron tú y ese postor. Vacío sin sesión, en tu propio
 * perfil, si es privado o si no se pudo leer: el resto no depende de esto.
 */
export function useCrossings(profile: Profile | null): Crossing[] {
  const userId = useUserId();
  const [crossings, setCrossings] = useState<Crossing[]>([]);

  // Depende del perfil y no solo de su id: al releerlo pudo cerrar una subasta.
  useEffect(() => {
    if (
      userId === null ||
      !profile ||
      profile.visibility !== "public" ||
      profile.bidder.id === userId
    ) {
      setCrossings([]);
      return;
    }
    let current = true;
    profileClient
      .getHeadToHead({ bidderId: profile.bidder.id, countryCode })
      .then(
        (response) => {
          if (!current) return;
          setCrossings(
            response.crossings.map((it) => ({
              pieceId: it.auctionId,
              closedAt: toDate(it.closedAtUnixMs),
              yourBid: it.yourBid,
              theirBid: it.theirBid,
            })),
          );
        },
        (error: unknown) => {
          logError("GetHeadToHead", error);
          if (current) setCrossings([]);
        },
      );
    return () => {
      current = false;
    };
  }, [userId, profile]);

  return crossings;
}

/** Quienes ya ganaron piezas. Solo se piden si se van a mostrar. */
export function useCollections(enabled: boolean): Collection[] {
  const [collections, setCollections] = useState<Collection[]>([]);

  useEffect(() => {
    if (!enabled) return;
    let current = true;
    profileClient.listCollections({ countryCode, limit: COLLECTIONS }).then(
      (response) => {
        if (!current) return;
        setCollections(
          response.collections.map(({ bidder, auctionIds, total }) => ({
            bidder: toBidder(bidder),
            pieceIds: auctionIds,
            total,
          })),
        );
      },
      (error: unknown) => logError("ListCollections", error),
    );
    return () => {
      current = false;
    };
  }, [enabled]);

  return enabled ? collections : [];
}

/** Sin historial: no hay nada que contar de esta persona todavía. */
export const hasNoHistory = ({ wins, lostBids }: Profile) =>
  wins.length + lostBids.length === 0;
